import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { logActivity } from "./activity";

type Tx = Prisma.TransactionClient;

export const PROPOSAL_DAYS = 7;

/**
 * Quem vota numa proposta: os participantes do jogo. Se o jogo não tiver
 * participantes, votam todos os membros do grupo.
 */
export async function voterIds(tx: Tx, groupGameId: string, groupId: string) {
  const parts = await tx.groupGameParticipant.findMany({
    where: { groupGameId },
    select: { userId: true },
  });
  if (parts.length > 0) return parts.map((p) => p.userId);
  const members = await tx.membership.findMany({ where: { groupId }, select: { userId: true } });
  return members.map((m) => m.userId);
}

/** Maioria simples: mais da metade dos votantes. */
export function votesNeeded(voters: number) {
  return Math.floor(voters / 2) + 1;
}

/**
 * Aprova quando os votos a favor atingem a maioria. Rejeita quando os votos
 * contra já tornam a maioria impossível. Senão, continua aberta.
 */
export function outcome(inFavor: number, against: number, voters: number) {
  const needed = votesNeeded(voters);
  if (inFavor >= needed) return "APROVADA" as const;
  if (against > voters - needed) return "REJEITADA" as const;
  return null;
}

/**
 * Recalcula a proposta e aplica o resultado. Roda dentro da transação do voto.
 * Votos de quem deixou de ser participante não contam.
 */
export async function settleProposal(tx: Tx, proposalId: string, actorId: string) {
  const p = await tx.gameProposal.findUnique({
    where: { id: proposalId },
    include: { votes: true, groupGame: { include: { game: true } } },
  });
  if (!p || p.status !== "ABERTA") return null;

  const voters = new Set(await voterIds(tx, p.groupGameId, p.groupId));
  const valid = p.votes.filter((v) => voters.has(v.userId));
  const result = outcome(
    valid.filter((v) => v.inFavor).length,
    valid.filter((v) => !v.inFavor).length,
    voters.size,
  );
  if (!result) return null;

  await tx.gameProposal.update({
    where: { id: p.id },
    data: { status: result, resolvedAt: new Date() },
  });
  await logActivity(tx, {
    groupId: p.groupId,
    actorId,
    action: result === "APROVADA" ? "proposal.approved" : "proposal.rejected",
    entityId: p.groupGameId,
    label: p.groupGame.game.name,
    newValue: p.kind,
  });
  if (result !== "APROVADA") return { result, kind: p.kind };

  if (p.kind === "DROPAR") {
    await tx.groupGame.update({ where: { id: p.groupGameId }, data: { status: "DROPADO" } });
  } else {
    // Apaga o jogo do grupo com jogatinas, votos e participantes. O histórico fica.
    await tx.groupGame.delete({ where: { id: p.groupGameId } });
  }
  return { result, kind: p.kind };
}

/**
 * Marca como expiradas as propostas abertas que passaram do prazo, com
 * registro no histórico. Chamado ao abrir as páginas do grupo.
 */
export async function expireProposals(groupId: string) {
  const expired = await prisma.gameProposal.findMany({
    where: { groupId, status: "ABERTA", expiresAt: { lt: new Date() } },
    include: { groupGame: { include: { game: true } } },
  });
  for (const p of expired) {
    await prisma.$transaction(async (tx) => {
      // updateMany com status ABERTA evita registrar duas vezes em acessos simultâneos.
      const { count } = await tx.gameProposal.updateMany({
        where: { id: p.id, status: "ABERTA" },
        data: { status: "EXPIRADA", resolvedAt: new Date() },
      });
      if (count === 0) return;
      await logActivity(tx, {
        groupId,
        actorId: p.createdById,
        action: "proposal.expired",
        entityId: p.groupGameId,
        label: p.groupGame.game.name,
        newValue: p.kind,
      });
    });
  }
}
