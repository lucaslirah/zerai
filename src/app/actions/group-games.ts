"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { parseGameInput, resolveGameInput, upsertGame } from "@/lib/games";
import { coverUrlSchema } from "@/lib/covers";
import { GROUP_EDITABLE_STATUSES } from "@/lib/labels";
import type { FormState } from "./groups";

const id = z.string().min(1).max(40);

/** Carrega o jogo do grupo e confirma que o usuário é membro desse grupo. */
async function loadGroupGame(groupGameId: unknown) {
  const parsed = id.safeParse(groupGameId);
  if (!parsed.success) throw new Error("Jogo inválido");
  const gg = await prisma.groupGame.findUnique({
    where: { id: parsed.data },
    include: { game: true },
  });
  if (!gg) throw new Error("Jogo não encontrado");
  const { user } = await requireMember(gg.groupId);
  return { gg, user };
}

export async function addGroupGame(_: FormState, formData: FormData): Promise<FormState> {
  const groupId = id.safeParse(formData.get("groupId"));
  if (!groupId.success) return { error: "Grupo inválido." };
  const { user } = await requireMember(groupId.data);

  const input = parseGameInput(formData);
  if (!input) return { error: "Escolha um jogo da busca ou digite um nome." };
  const resolved = await resolveGameInput(input);
  if (!resolved) return { error: "Não encontrei este jogo na Steam." };

  const result = await prisma.$transaction(async (tx) => {
    const game = await upsertGame(tx, resolved);
    const exists = await tx.groupGame.findUnique({
      where: { groupId_gameId: { groupId: groupId.data, gameId: game.id } },
    });
    if (exists) return { error: `${game.name} já está na fila do grupo.` };

    const last = await tx.groupGame.aggregate({
      where: { groupId: groupId.data },
      _max: { position: true },
    });
    const gg = await tx.groupGame.create({
      data: {
        groupId: groupId.data,
        gameId: game.id,
        position: (last._max.position ?? 0) + 1,
        createdById: user.id,
        // Quem adiciona entra como participante.
        participants: { create: { userId: user.id } },
      },
    });
    await logActivity(tx, {
      groupId: groupId.data,
      actorId: user.id,
      action: "group_game.added",
      entityId: gg.id,
      label: game.name,
    });
    return { ok: `${game.name} entrou na fila.` };
  });

  if (result.ok) refresh();
  return result;
}

export async function setGroupGameStatus(formData: FormData) {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const status = z.enum(GROUP_EDITABLE_STATUSES).safeParse(formData.get("status"));
  // Dropar ou mudar um jogo já dropado exige votação (fase 2).
  if (!status.success || gg.status === "DROPADO") {
    throw new Error("Status inválido");
  }
  if (status.data === gg.status) return;

  await prisma.$transaction(async (tx) => {
    await tx.groupGame.update({ where: { id: gg.id }, data: { status: status.data } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "group_game.status",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: gg.status,
      newValue: status.data,
    });
  });
  refresh();
}

/** Troca de lugar com o vizinho de cima ou de baixo na fila ativa. */
export async function moveGroupGame(formData: FormData) {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const direction = z.enum(["up", "down"]).parse(formData.get("direction"));

  await prisma.$transaction(async (tx) => {
    const queue = await tx.groupGame.findMany({
      where: { groupId: gg.groupId, status: { in: ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] } },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });
    const i = queue.findIndex((q) => q.id === gg.id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= queue.length) return;

    const a = queue[i];
    const b = queue[j];
    await tx.groupGame.update({ where: { id: a.id }, data: { position: b.position } });
    await tx.groupGame.update({ where: { id: b.id }, data: { position: a.position } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "group_game.moved",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: String(i + 1),
      newValue: String(j + 1),
    });
  });
  refresh();
}

export async function toggleParticipant(formData: FormData) {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const targetId = id.parse(formData.get("userId"));

  const target = await prisma.membership.findUnique({
    where: { groupId_userId: { groupId: gg.groupId, userId: targetId } },
    include: { user: { select: { name: true } } },
  });
  if (!target) throw new Error("Este usuário não é membro do grupo");

  await prisma.$transaction(async (tx) => {
    const key = { groupGameId_userId: { groupGameId: gg.id, userId: targetId } };
    const existing = await tx.groupGameParticipant.findUnique({ where: key });
    if (existing) {
      await tx.groupGameParticipant.delete({ where: key });
    } else {
      await tx.groupGameParticipant.create({ data: { groupGameId: gg.id, userId: targetId } });
    }
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: existing ? "group_game.participant_removed" : "group_game.participant_added",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: existing ? target.user.name : null,
      newValue: existing ? null : target.user.name,
    });
  });
  refresh();
}

/** Capa de um jogo fora da Steam. Cada jogo manual pertence a uma única fila. */
export async function setGroupGameCover(_: FormState, formData: FormData): Promise<FormState> {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  if (gg.game.steamAppId) return { error: "Jogos da Steam usam a capa da loja." };
  const cover = coverUrlSchema.safeParse(formData.get("coverUrl") ?? "");
  if (!cover.success) return { error: cover.error.issues[0].message };
  if (cover.data === gg.game.coverUrl) return { ok: "Capa mantida." };

  await prisma.$transaction(async (tx) => {
    await tx.game.update({ where: { id: gg.gameId }, data: { coverUrl: cover.data } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: cover.data ? "group_game.cover" : "group_game.cover_removed",
      entityId: gg.id,
      label: gg.game.name,
    });
  });
  refresh();
  return { ok: cover.data ? "Capa atualizada." : "Capa removida." };
}

/** Horas para zerar a história, informadas pelo grupo. Vazio apaga. */
export async function setEstimatedHours(_: FormState, formData: FormData): Promise<FormState> {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const raw = String(formData.get("estimatedHours") ?? "").trim();
  const parsed = z.coerce.number().int().min(1).max(1000).safeParse(raw);
  if (raw !== "" && !parsed.success) return { error: "Informe um número inteiro de horas, de 1 a 1000." };
  const hours = raw === "" ? null : parsed.data!;
  if (hours === gg.estimatedHours) return { ok: "Tempo mantido." };

  await prisma.$transaction(async (tx) => {
    await tx.groupGame.update({ where: { id: gg.id }, data: { estimatedHours: hours } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "group_game.estimate",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: gg.estimatedHours?.toString() ?? null,
      newValue: hours?.toString() ?? null,
    });
  });
  refresh();
  return { ok: hours ? "Tempo para zerar atualizado." : "Tempo para zerar removido." };
}

/** Correção manual do progresso (0 a 100). Vazio volta ao cálculo automático. */
export async function setProgressOverride(_: FormState, formData: FormData): Promise<FormState> {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const raw = String(formData.get("progress") ?? "").trim();
  const parsed = z.coerce.number().int().min(0).max(100).safeParse(raw);
  if (raw !== "" && !parsed.success) return { error: "Informe um número de 0 a 100." };
  const value = raw === "" ? null : parsed.data!;
  if (value === gg.progressOverride) return { ok: "Progresso mantido." };

  await prisma.$transaction(async (tx) => {
    await tx.groupGame.update({ where: { id: gg.id }, data: { progressOverride: value } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "group_game.progress_override",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: gg.progressOverride?.toString() ?? null,
      newValue: value?.toString() ?? null,
    });
  });
  refresh();
  return { ok: value === null ? "Voltou ao cálculo automático." : "Progresso corrigido." };
}
