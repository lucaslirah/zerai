"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { logPersonalActivity } from "@/lib/activity";
import { parseGameInput, resolveGameInput, upsertGame } from "@/lib/games";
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
