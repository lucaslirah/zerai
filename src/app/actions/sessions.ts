"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { syncGroupGameAchievements } from "@/lib/achievements";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { parseLocalDateTime } from "@/lib/datetime";
import { RSVPS } from "@/lib/labels";
import type { FormState } from "./groups";

const id = z.string().min(1).max(40);
const ACTIVE = ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] as const;
const DAY = 86_400_000;

/** Carrega a jogatina e confirma que o usuário é membro do grupo dela. */
async function loadSession(sessionId: unknown) {
  const parsed = id.safeParse(sessionId);
  if (!parsed.success) throw new Error("Jogatina inválida");
  const session = await prisma.gameSession.findUnique({
    where: { id: parsed.data },
    include: { groupGame: { include: { game: true } } },
  });
  if (!session) throw new Error("Jogatina não encontrada");
  const { user } = await requireMember(session.groupId);
  return { session, user };
}

async function loadGroupGame(groupGameId: unknown) {
  const parsed = id.safeParse(groupGameId);
  if (!parsed.success) return null;
  const gg = await prisma.groupGame.findUnique({
    where: { id: parsed.data },
    include: { game: true },
  });
  if (!gg) return null;
  const { user } = await requireMember(gg.groupId);
  return { gg, user };
}

const notesSchema = z.string().trim().max(200).optional();

export async function scheduleSession(_: FormState, formData: FormData): Promise<FormState> {
  const loaded = await loadGroupGame(formData.get("groupGameId"));
  if (!loaded) return { error: "Escolha um jogo do grupo." };
  const { gg, user } = loaded;
  if (!(ACTIVE as readonly string[]).includes(gg.status)) {
    return { error: "Só dá para agendar jogos que ainda estão na fila." };
  }

  const startsAt = parseLocalDateTime(String(formData.get("startsAt") ?? ""));
  if (!startsAt) return { error: "Informe a data e a hora." };
  const now = Date.now();
  if (startsAt.getTime() < now - 5 * 60_000) {
    return { error: "Essa data já passou. Para uma jogatina que já aconteceu, use \"Registrar uma jogatina que já aconteceu\"." };
  }
  if (startsAt.getTime() > now + 365 * DAY) return { error: "Agende para no máximo um ano à frente." };
  const notes = notesSchema.safeParse(formData.get("notes") || undefined);
  if (!notes.success) return { error: "A observação pode ter até 200 caracteres." };

  await prisma.$transaction(async (tx) => {
    await tx.gameSession.create({
      data: {
        groupId: gg.groupId,
        groupGameId: gg.id,
        startsAt,
        notes: notes.data || null,
        createdById: user.id,
        // Quem agenda já está confirmado.
        attendances: { create: { userId: user.id, rsvp: "VOU" } },
      },
    });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "session.scheduled",
      entityId: gg.id,
      label: gg.game.name,
      newValue: startsAt.toISOString(),
    });
  });
  refresh();
  return { ok: "Jogatina agendada." };
}

export async function setRsvp(formData: FormData) {
  const { session, user } = await loadSession(formData.get("sessionId"));
  const rsvp = z.enum(RSVPS).parse(formData.get("rsvp"));
  if (session.status !== "AGENDADA") throw new Error("Esta jogatina não está mais aberta");

  const key = { sessionId_userId: { sessionId: session.id, userId: user.id } };
  const current = await prisma.sessionAttendance.findUnique({ where: key });
  if (current?.rsvp === rsvp) return;

  await prisma.$transaction(async (tx) => {
    await tx.sessionAttendance.upsert({
      where: key,
      create: { sessionId: session.id, userId: user.id, rsvp },
      update: { rsvp },
    });
    await logActivity(tx, {
      groupId: session.groupId,
      actorId: user.id,
      action: "session.rsvp",
      entityId: session.groupGameId,
      label: session.groupGame.game.name,
      oldValue: current?.rsvp ?? null,
      newValue: `${session.startsAt.toISOString()}|${rsvp}`,
    });
  });
  refresh();
}

export async function cancelSession(formData: FormData) {
  const { session, user } = await loadSession(formData.get("sessionId"));
  if (session.status !== "AGENDADA") throw new Error("Esta jogatina não está mais aberta");

  await prisma.$transaction(async (tx) => {
    await tx.gameSession.update({ where: { id: session.id }, data: { status: "CANCELADA" } });
    await logActivity(tx, {
      groupId: session.groupId,
      actorId: user.id,
      action: "session.cancelled",
      entityId: session.groupGameId,
      label: session.groupGame.game.name,
      oldValue: session.startsAt.toISOString(),
    });
  });
  refresh();
}

/**
 * Registra uma jogatina que aconteceu: a agendada (sessionId) ou uma avulsa
 * (groupGameId + startsAt). Guarda a duração e quem jogou.
 */
export async function registerSession(_: FormState, formData: FormData): Promise<FormState> {
  const hours = z.coerce.number().int().min(0).max(24).safeParse(formData.get("hours") || 0);
  const mins = z.coerce.number().int().min(0).max(59).safeParse(formData.get("minutes") || 0);
  if (!hours.success || !mins.success) return { error: "Duração inválida." };
  const durationMinutes = hours.data * 60 + mins.data;
  if (durationMinutes < 5 || durationMinutes > 24 * 60) {
    return { error: "A duração precisa ficar entre 5 minutos e 24 horas." };
  }

  const playerIds = z.array(id).max(50).safeParse(formData.getAll("players"));
  if (!playerIds.success || playerIds.data.length === 0) return { error: "Marque quem jogou." };

  // Jogatina agendada ou avulsa.
  let target: { groupId: string; groupGameId: string; sessionId: string | null; startsAt: Date };
  let gameName: string;
  let gameStatus: string;
  let actorId: string;

  if (formData.get("sessionId")) {
    const { session, user } = await loadSession(formData.get("sessionId"));
    if (session.status !== "AGENDADA") return { error: "Esta jogatina já foi registrada ou cancelada." };
    if (session.startsAt.getTime() > Date.now()) return { error: "Essa jogatina ainda não começou." };
    target = { groupId: session.groupId, groupGameId: session.groupGameId, sessionId: session.id, startsAt: session.startsAt };
    gameName = session.groupGame.game.name;
    gameStatus = session.groupGame.status;
    actorId = user.id;
  } else {
    const loaded = await loadGroupGame(formData.get("groupGameId"));
    if (!loaded) return { error: "Escolha um jogo do grupo." };
    const startsAt = parseLocalDateTime(String(formData.get("startsAt") ?? ""));
    if (!startsAt) return { error: "Informe quando a jogatina começou." };
    if (startsAt.getTime() > Date.now()) return { error: "Essa data ainda não chegou. Para o futuro, use \"Agendar\"." };
    if (startsAt.getTime() < Date.now() - 365 * DAY) return { error: "Registre jogatinas de até um ano atrás." };
    target = { groupId: loaded.gg.groupId, groupGameId: loaded.gg.id, sessionId: null, startsAt };
    gameName = loaded.gg.game.name;
    gameStatus = loaded.gg.status;
    actorId = loaded.user.id;
  }

  const members = await prisma.membership.findMany({
    where: { groupId: target.groupId, userId: { in: playerIds.data } },
    select: { userId: true },
  });
  if (members.length !== new Set(playerIds.data).size) return { error: "Só membros do grupo podem ser marcados." };
  const players = members.map((m) => m.userId);

  await prisma.$transaction(async (tx) => {
    let sessionId = target.sessionId;
    if (sessionId) {
      await tx.gameSession.update({
        where: { id: sessionId },
        data: { status: "REALIZADA", durationMinutes },
      });
      await tx.sessionAttendance.updateMany({ where: { sessionId }, data: { attended: false } });
    } else {
      const created = await tx.gameSession.create({
        data: {
          groupId: target.groupId,
          groupGameId: target.groupGameId,
          startsAt: target.startsAt,
          durationMinutes,
          status: "REALIZADA",
          createdById: actorId,
        },
      });
      sessionId = created.id;
    }
    for (const userId of players) {
      await tx.sessionAttendance.upsert({
        where: { sessionId_userId: { sessionId, userId } },
        create: { sessionId, userId, attended: true },
        update: { attended: true },
      });
    }
    await logActivity(tx, {
      groupId: target.groupId,
      actorId,
      action: "session.registered",
      entityId: target.groupGameId,
      label: gameName,
      newValue: `${target.startsAt.toISOString()}|${durationMinutes}`,
    });
    // Jogou, então o jogo está em andamento.
    if (gameStatus === "QUERO_JOGAR" || gameStatus === "PAUSADO") {
      await tx.groupGame.update({ where: { id: target.groupGameId }, data: { status: "JOGANDO" } });
      await logActivity(tx, {
        groupId: target.groupId,
        actorId,
        action: "group_game.status",
        entityId: target.groupGameId,
        label: gameName,
        oldValue: gameStatus,
        newValue: "JOGANDO",
      });
    }
  });
  // Busca as conquistas de quem jogou, depois de responder. Só faz sentido em
  // jogos da Steam com marcos configurados.
  const groupGameId = target.groupGameId;
  after(async () => {
    const gg = await prisma.groupGame.findUnique({
      where: { id: groupGameId },
      select: { game: { select: { steamAppId: true } }, _count: { select: { milestones: true } } },
    });
    if (gg?.game.steamAppId && gg._count.milestones > 0 && process.env.STEAM_API_KEY) {
      await syncGroupGameAchievements(groupGameId).catch(() => null);
    }
  });
  refresh();
  return { ok: "Jogatina registrada." };
}
