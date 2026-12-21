import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { createGroup } from "@/app/actions/groups";
import { SimpleActionForm } from "@/components/simple-action-form";
import { Loading } from "@/components/ui";

export default function GroupsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Seus grupos</h1>
      <Suspense fallback={<Loading />}>
        <GroupList />
      </Suspense>
      <section className="card space-y-2">
        <h2 className="font-semibold">Criar grupo</h2>
        <SimpleActionForm
          action={createGroup}
          name="name"
          placeholder="Nome do grupo"
          submitLabel="Criar"
          maxLength={60}
        />
        <p className="text-sm text-slate-400">
          Para entrar no grupo de um amigo, abra o link de convite que ele enviar.
        </p>
      </section>
    </div>
  );
}

async function GroupList() {
  const user = await requireUser();
  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    orderBy: { joinedAt: "asc" },
    include: {
      group: {
        include: {
          _count: { select: { members: true, games: true } },
        },
      },
    },
  });

  if (memberships.length === 0) {
    return <p className="text-slate-400">Você ainda não está em nenhum grupo.</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {memberships.map(({ group }) => (
        <li key={group.id}>
          <Link href={`/g/${group.id}`} className="card block hover:border-emerald-600">
            <p className="font-semibold">{group.name}</p>
            <p className="text-sm text-slate-400">
              {group._count.members} {group._count.members === 1 ? "membro" : "membros"} ·{" "}
              {group._count.games} {group._count.games === 1 ? "jogo" : "jogos"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
