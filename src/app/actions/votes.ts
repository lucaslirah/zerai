"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { PROPOSAL_DAYS, settleProposal, voterIds } from "@/lib/proposals";
import type { FormState } from "./groups";

const id = z.string().min(1).max(40);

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

/** Liga ou desliga o "Tenho interesse" do usuário no jogo. */
export async function toggleInterest(formData: FormData) {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const key = { groupGameId_userId: { groupGameId: gg.id, userId: user.id } };

  await prisma.$transaction(async (tx) => {
    const existing = await tx.interestVote.findUnique({ where: key });
    if (existing) await tx.interestVote.delete({ where: key });
    else await tx.interestVote.create({ data: { groupGameId: gg.id, userId: user.id } });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: existing ? "interest.removed" : "interest.added",
      entityId: gg.id,
      label: gg.game.name,
    });
  });
  refresh();
}

export async function openProposal(_: FormState, formData: FormData): Promise<FormState> {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  const kind = z.enum(["REMOVER", "DROPAR"]).safeParse(formData.get("kind"));
  if (!kind.success) return { error: "Escolha remover ou dropar." };
  if (kind.data === "DROPAR" && gg.status === "DROPADO") return { error: "Este jogo já está dropado." };
  const reason = z.string().trim().max(200).safeParse(formData.get("reason") ?? "");
  if (!reason.success) return { error: "O motivo pode ter até 200 caracteres." };

  const result = await prisma.$transaction(async (tx) => {
    const open = await tx.gameProposal.findFirst({
      where: { groupGameId: gg.id, status: "ABERTA", expiresAt: { gt: new Date() } },
    });
    if (open) return { error: "Já existe uma votação aberta para este jogo." };

    const proposal = await tx.gameProposal.create({
      data: {
        groupId: gg.groupId,
        groupGameId: gg.id,
        kind: kind.data,
        reason: reason.data || null,
        createdById: user.id,
        expiresAt: new Date(Date.now() + PROPOSAL_DAYS * 86_400_000),
      },
    });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "proposal.opened",
      entityId: gg.id,
      label: gg.game.name,
      newValue: kind.data,
    });
    // Quem propõe vota a favor, se for votante.
    const voters = await voterIds(tx, gg.id, gg.groupId);
    if (voters.includes(user.id)) {
      await tx.proposalVote.create({ data: { proposalId: proposal.id, userId: user.id, inFavor: true } });
      const settled = await settleProposal(tx, proposal.id, user.id);
      if (settled?.result === "APROVADA" && settled.kind === "REMOVER") return { removed: true };
    }
    return { ok: "Votação aberta." };
  });

  // Aprovada na hora (único votante): o jogo saiu do grupo.
  if ("removed" in result) redirect(`/g/${gg.groupId}`);
  if (result.ok) refresh();
  return result;
}

export async function voteProposal(formData: FormData) {
  const proposalId = id.parse(formData.get("proposalId"));
  const inFavor = z.enum(["sim", "nao"]).parse(formData.get("vote")) === "sim";
  const proposal = await prisma.gameProposal.findUnique({
    where: { id: proposalId },
    include: { groupGame: { include: { game: true } } },
  });
  if (!proposal) throw new Error("Votação não encontrada");
  const { user } = await requireMember(proposal.groupId);
  if (proposal.status !== "ABERTA" || proposal.expiresAt <= new Date()) {
    throw new Error("Esta votação já terminou");
  }

  const settled = await prisma.$transaction(async (tx) => {
    const voters = await voterIds(tx, proposal.groupGameId, proposal.groupId);
    if (!voters.includes(user.id)) throw new Error("Só os participantes do jogo votam");

    const key = { proposalId_userId: { proposalId, userId: user.id } };
    const current = await tx.proposalVote.findUnique({ where: key });
    if (current?.inFavor === inFavor) return null;
    await tx.proposalVote.upsert({
      where: key,
      create: { proposalId, userId: user.id, inFavor },
      update: { inFavor },
    });
    await logActivity(tx, {
      groupId: proposal.groupId,
      actorId: user.id,
      action: "proposal.vote",
      entityId: proposal.groupGameId,
      label: proposal.groupGame.game.name,
      oldValue: proposal.kind,
      newValue: inFavor ? "A_FAVOR" : "CONTRA",
    });
    return settleProposal(tx, proposalId, user.id);
  });
  if (settled?.result === "APROVADA" && settled.kind === "REMOVER") redirect(`/g/${proposal.groupId}`);
  refresh();
}

/** Um jogo dropado pode voltar para o fim da fila, sem votação. */
export async function restoreGroupGame(formData: FormData) {
  const { gg, user } = await loadGroupGame(formData.get("groupGameId"));
  if (gg.status !== "DROPADO") throw new Error("Este jogo não está dropado");

  await prisma.$transaction(async (tx) => {
    const last = await tx.groupGame.aggregate({
      where: { groupId: gg.groupId },
      _max: { position: true },
    });
    await tx.groupGame.update({
      where: { id: gg.id },
      data: { status: "QUERO_JOGAR", position: (last._max.position ?? 0) + 1 },
    });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "group_game.status",
      entityId: gg.id,
      label: gg.game.name,
      oldValue: "DROPADO",
      newValue: "QUERO_JOGAR",
    });
  });
  refresh();
}
