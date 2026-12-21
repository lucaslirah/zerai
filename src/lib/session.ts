import "server-only";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./prisma";

export type CurrentUser = {
  id: string;
  name: string;
  image: string | null;
  steamId: string | null;
};

/** Usuário logado ou null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user;
  return {
    id: u.id,
    name: u.name,
    image: u.image ?? null,
    steamId: (u as { steamId?: string | null }).steamId ?? null,
  };
}

/** Usuário logado. Redireciona para a página inicial se não houver sessão. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  return user;
}

/**
 * Garante que o usuário logado é membro do grupo.
 * Responde 404 para não revelar a existência de grupos alheios.
 */
export async function requireMember(groupId: string) {
  const user = await requireUser();
  const membership = await prisma.membership.findUnique({
    where: { groupId_userId: { groupId, userId: user.id } },
    include: { group: true },
  });
  if (!membership) notFound();
  return { user, group: membership.group };
}
