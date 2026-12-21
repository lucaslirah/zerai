import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";

type Tx = Prisma.TransactionClient;

export type ActivityInput = {
  groupId: string;
  actorId: string;
  action: string;
  entityId?: string;
  label?: string;
  oldValue?: string | null;
  newValue?: string | null;
};

export async function logActivity(tx: Tx, input: ActivityInput) {
  await tx.activity.create({ data: input });
}

/**
 * Alterações na lista individual aparecem no histórico de todos os grupos
 * de que o usuário participa.
 */
export async function logPersonalActivity(
  tx: Tx,
  input: Omit<ActivityInput, "groupId">,
) {
  const groups = await tx.membership.findMany({
    where: { userId: input.actorId },
    select: { groupId: true },
  });
  if (groups.length === 0) return;
  await tx.activity.createMany({
    data: groups.map((g) => ({ ...input, groupId: g.groupId })),
  });
}

export async function getActivities(groupId: string, take = 50) {
  return prisma.activity.findMany({
    where: { groupId },
    orderBy: { createdAt: "desc" },
    take,
    include: { actor: { select: { id: true, name: true, image: true } } },
  });
}
