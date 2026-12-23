"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { logPersonalActivity } from "@/lib/activity";
import { parseGameInput, resolveGameInput, upsertGame } from "@/lib/games";
import { coverUrlSchema } from "@/lib/covers";
import { describePlaytime, syncUserPlaytime } from "@/lib/playtime";
import { ALL_STATUSES } from "@/lib/labels";
import type { FormState } from "./groups";

/** Só o dono edita a própria lista. Os outros membros apenas visualizam. */
async function loadOwnUserGame(userGameId: unknown) {
  const user = await requireUser();
  const parsed = z.string().min(1).max(40).safeParse(userGameId);
  if (!parsed.success) throw new Error("Jogo inválido");
  const ug = await prisma.userGame.findUnique({
    where: { id: parsed.data },
    include: { game: true },
  });
  if (!ug || ug.userId !== user.id) throw new Error("Jogo não encontrado");
  return { ug, user };
}

export async function addUserGame(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const input = parseGameInput(formData);
  if (!input) return { error: "Escolha um jogo da busca ou digite um nome." };
  const resolved = await resolveGameInput(input);
  if (!resolved) return { error: "Não encontrei este jogo na Steam." };

  const result = await prisma.$transaction(async (tx) => {
    const game = await upsertGame(tx, resolved);
    const exists = await tx.userGame.findUnique({
      where: { userId_gameId: { userId: user.id, gameId: game.id } },
    });
    if (exists) return { error: `${game.name} já está na sua lista.` };

    const last = await tx.userGame.aggregate({
      where: { userId: user.id },
      _max: { position: true },
    });
    const ug = await tx.userGame.create({
      data: { userId: user.id, gameId: game.id, position: (last._max.position ?? 0) + 1 },
    });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: "user_game.added",
      entityId: ug.id,
      label: game.name,
    });
    return { ok: `${game.name} entrou na sua lista.` };
  });

  if (result.ok) refresh();
  return result;
}

export async function setUserGameStatus(formData: FormData) {
  const { ug, user } = await loadOwnUserGame(formData.get("userGameId"));
  const status = z.enum(ALL_STATUSES).parse(formData.get("status"));
  if (status === ug.status) return;

  await prisma.$transaction(async (tx) => {
    await tx.userGame.update({ where: { id: ug.id }, data: { status } });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: "user_game.status",
      entityId: ug.id,
      label: ug.game.name,
      oldValue: ug.status,
      newValue: status,
    });
  });
  refresh();
}

export async function moveUserGame(formData: FormData) {
  const { ug, user } = await loadOwnUserGame(formData.get("userGameId"));
  const direction = z.enum(["up", "down"]).parse(formData.get("direction"));

  await prisma.$transaction(async (tx) => {
    const queue = await tx.userGame.findMany({
      where: { userId: user.id, status: { in: ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] } },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });
    const i = queue.findIndex((q) => q.id === ug.id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= queue.length) return;

    const a = queue[i];
    const b = queue[j];
    await tx.userGame.update({ where: { id: a.id }, data: { position: b.position } });
    await tx.userGame.update({ where: { id: b.id }, data: { position: a.position } });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: "user_game.moved",
      entityId: ug.id,
      label: ug.game.name,
      oldValue: String(i + 1),
      newValue: String(j + 1),
    });
  });
  refresh();
}

export async function removeUserGame(formData: FormData) {
  const { ug, user } = await loadOwnUserGame(formData.get("userGameId"));
  await prisma.$transaction(async (tx) => {
    await tx.userGame.delete({ where: { id: ug.id } });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: "user_game.removed",
      entityId: ug.id,
      label: ug.game.name,
    });
  });
  refresh();
}

/** Capa de um jogo fora da Steam da própria lista. */
export async function setUserGameCover(_: FormState, formData: FormData): Promise<FormState> {
  const { ug, user } = await loadOwnUserGame(formData.get("userGameId"));
  if (ug.game.steamAppId) return { error: "Jogos da Steam usam a capa da loja." };
  const cover = coverUrlSchema.safeParse(formData.get("coverUrl") ?? "");
  if (!cover.success) return { error: cover.error.issues[0].message };
  if (cover.data === ug.game.coverUrl) return { ok: "Capa mantida." };

  await prisma.$transaction(async (tx) => {
    await tx.game.update({ where: { id: ug.gameId }, data: { coverUrl: cover.data } });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: cover.data ? "user_game.cover" : "user_game.cover_removed",
      entityId: ug.id,
      label: ug.game.name,
    });
  });
  refresh();
  return { ok: cover.data ? "Capa atualizada." : "Capa removida." };
}

/** Horas para zerar um jogo da própria lista. Vazio apaga. */
export async function setUserGameEstimate(_: FormState, formData: FormData): Promise<FormState> {
  const { ug } = await loadOwnUserGame(formData.get("userGameId"));
  const raw = String(formData.get("estimatedHours") ?? "").trim();
  const parsed = z.coerce.number().int().min(1).max(1000).safeParse(raw);
  if (raw !== "" && !parsed.success) return { error: "Informe um número inteiro de horas, de 1 a 1000." };
  const hours = raw === "" ? null : parsed.data!;
  if (hours !== ug.estimatedHours) {
    await prisma.userGame.update({ where: { id: ug.id }, data: { estimatedHours: hours } });
    refresh();
  }
  return { ok: "Tempo para zerar salvo." };
}

/** Lê na Steam as horas jogadas dos jogos da própria lista. */
export async function syncMyPlaytime(): Promise<FormState> {
  const user = await requireUser();
  const last = await prisma.userGame.aggregate({ where: { userId: user.id }, _max: { playtimeSyncedAt: true } });
  if (last._max.playtimeSyncedAt && Date.now() - last._max.playtimeSyncedAt.getTime() < 60_000) {
    return { ok: "Atualizado há menos de um minuto." };
  }
  const r = await syncUserPlaytime(user.id);
  refresh();
  return r.result === "ok" ? { ok: describePlaytime(r) } : { error: describePlaytime(r) };
}
