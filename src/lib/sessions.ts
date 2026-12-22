import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { formatSessionDate } from "./datetime";

const sessionInclude = {
  groupGame: { include: { game: true } },
  attendances: {
    include: { user: { select: { id: true, name: true, image: true } } },
    orderBy: { user: { name: "asc" } },
  },
} satisfies Prisma.GameSessionInclude;

export type SessionWithDetails = Prisma.GameSessionGetPayload<{ include: typeof sessionInclude }>;

export function findSessions(where: Prisma.GameSessionWhereInput, orderBy: "asc" | "desc", take?: number) {
  return prisma.gameSession.findMany({
    where,
    orderBy: { startsAt: orderBy },
    take,
    include: sessionInclude,
  });
}

/** Membros do grupo, para marcar quem jogou. */
export function groupMembers(groupId: string) {
  return prisma.membership
    .findMany({
      where: { groupId },
      orderBy: { joinedAt: "asc" },
      include: { user: { select: { id: true, name: true } } },
    })
    .then((ms) => ms.map((m) => m.user));
}

export function baseUrl() {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Mensagem pronta para o WhatsApp sobre uma jogatina agendada. */
export function whatsappLink(s: SessionWithDetails) {
  const names = (rsvp: string) =>
    s.attendances
      .filter((a) => a.rsvp === rsvp)
      .map((a) => a.user.name.split(" ")[0])
      .join(", ");
  const lines = [
    `🎮 Jogatina de *${s.groupGame.game.name}*`,
    `📅 ${formatSessionDate(s.startsAt)}`,
  ];
  if (s.notes) lines.push(`📝 ${s.notes}`);
  if (names("VOU")) lines.push(`✅ Vão: ${names("VOU")}`);
  if (names("TALVEZ")) lines.push(`🤔 Talvez: ${names("TALVEZ")}`);
  lines.push("", `Confirma presença no Zeraí: ${baseUrl()}/g/${s.groupId}/jogatinas`);
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}
