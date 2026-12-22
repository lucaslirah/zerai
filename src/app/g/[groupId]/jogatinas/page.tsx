import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { registerSession, scheduleSession } from "@/app/actions/sessions";
import { findSessions, groupMembers } from "@/lib/sessions";
import { SessionCard } from "@/components/session-card";
import { RegisterSessionForm, ScheduleSessionForm } from "@/components/session-forms";
import { Loading } from "@/components/ui";

type Props = PageProps<"/g/[groupId]/jogatinas">;

export default function SessionsPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Sessions params={params} />
    </Suspense>
  );
}

async function Sessions({ params }: Pick<Props, "params">) {
  const { groupId } = await params;
  const { user } = await requireMember(groupId);
  const now = new Date();

  const [games, members, open, done] = await Promise.all([
    prisma.groupGame.findMany({
      where: { groupId, status: { in: ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] } },
      orderBy: { position: "asc" },
      select: { id: true, game: { select: { name: true } } },
    }),
    groupMembers(groupId),
    findSessions({ groupId, status: "AGENDADA" }, "asc"),
    findSessions({ groupId, status: { in: ["REALIZADA", "CANCELADA"] } }, "desc", 30),
  ]);
  const options = games.map((g) => ({ id: g.id, name: g.game.name }));
  const pending = open.filter((s) => s.startsAt <= now);
  const upcoming = open.filter((s) => s.startsAt > now);
  const card = (s: (typeof open)[number]) => (
    <SessionCard key={s.id} session={s} userId={user.id} members={members} now={now} />
  );

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <h2 className="font-semibold">Agendar jogatina</h2>
        {options.length === 0 ? (
          <p className="text-sm text-slate-400">Adicione um jogo à fila do grupo para agendar.</p>
        ) : (
          <ScheduleSessionForm action={scheduleSession} games={options} />
        )}
        {options.length > 0 && (
          <details className="rounded-lg border border-slate-700 p-3">
            <summary className="cursor-pointer text-sm font-medium">Registrar uma jogatina que já aconteceu</summary>
            <div className="pt-3">
              <RegisterSessionForm action={registerSession} games={options} members={members} defaultPlayers={[user.id]} />
            </div>
          </details>
        )}
      </section>

      {pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Aguardando registro ({pending.length})</h2>
          <p className="text-sm text-slate-400">Já passaram do horário. Registre quanto tempo jogaram e quem jogou.</p>
          {pending.map(card)}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Próximas ({upcoming.length})</h2>
        {upcoming.length === 0 && <p className="text-slate-400">Nenhuma jogatina agendada.</p>}
        {upcoming.map(card)}
      </section>

      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-slate-400">Anteriores</h2>
          {done.map(card)}
        </section>
      )}
    </div>
  );
}
