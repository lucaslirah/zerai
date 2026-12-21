import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { steamProfileUrl } from "@/lib/steam";
import { Avatar, Loading } from "@/components/ui";

export default function MembersPage({ params }: PageProps<"/g/[groupId]/membros">) {
  return (
    <Suspense fallback={<Loading />}>
      <Members params={params} />
    </Suspense>
  );
}

async function Members({ params }: Pick<PageProps<"/g/[groupId]/membros">, "params">) {
  const { groupId } = await params;
  await requireMember(groupId);

  const members = await prisma.membership.findMany({
    where: { groupId },
    orderBy: { joinedAt: "asc" },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          image: true,
          steamId: true,
          _count: { select: { userGames: true } },
        },
      },
    },
  });

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {members.map(({ user }) => (
        <li key={user.id} className="card flex items-center gap-3">
          <Avatar name={user.name} image={user.image} size={40} />
          <div className="flex-1">
            <Link href={`/g/${groupId}/membros/${user.id}`} className="font-medium hover:underline">
              {user.name}
            </Link>
            <p className="text-sm text-slate-400">
              {user._count.userGames} {user._count.userGames === 1 ? "jogo" : "jogos"} na lista ·{" "}
              {user.steamId ? (
                <a href={steamProfileUrl(user.steamId)} target="_blank" rel="noopener noreferrer" className="link">
                  Steam
                </a>
              ) : (
                <span className="text-amber-400">sem Steam vinculada</span>
              )}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
