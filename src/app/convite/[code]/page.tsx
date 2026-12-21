import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { joinGroup } from "@/app/actions/groups";
import { SignInButton } from "@/components/sign-in-button";
import { Loading } from "@/components/ui";

export default function InvitePage({ params }: PageProps<"/convite/[code]">) {
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <Suspense fallback={<Loading />}>
        <Invite params={params} />
      </Suspense>
    </div>
  );
}

async function Invite({ params }: Pick<PageProps<"/convite/[code]">, "params">) {
  const { code } = await params;
  const group = await prisma.group.findUnique({
    where: { inviteCode: code },
    select: { id: true, name: true, _count: { select: { members: true } } },
  });

  if (!group) {
    return <p className="text-slate-300">Convite inválido ou expirado.</p>;
  }

  const user = await getCurrentUser();
  if (user) {
    const member = await prisma.membership.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: user.id } },
    });
    if (member) redirect(`/g/${group.id}`);
  }

  return (
    <div className="card space-y-4">
      <p className="text-slate-400">Você foi convidado para</p>
      <h1 className="text-2xl font-bold">{group.name}</h1>
      <p className="text-sm text-slate-400">
        {group._count.members} {group._count.members === 1 ? "membro" : "membros"}
      </p>
      {user ? (
        <form action={joinGroup}>
          <input type="hidden" name="code" value={code} />
          <button type="submit" className="btn-primary">
            Entrar no grupo
          </button>
        </form>
      ) : (
        <SignInButton callbackURL={`/convite/${code}`} />
      )}
    </div>
  );
}
