import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { addGroupGame, moveGroupGame } from "@/app/actions/group-games";
import { GameSearchForm } from "@/components/game-search-form";
import { InviteLink } from "@/components/invite-link";
import { Avatar, Cover, Loading, ProgressBar, StatusBadge } from "@/components/ui";
import { computeProgress, playedMinutesByGroupGame } from "@/lib/progress";
import { formatSessionDateRelative } from "@/lib/datetime";
import { after } from "next/server";
import { expireProposals } from "@/lib/proposals";
import { InterestButton } from "@/components/vote-panels";

const ACTIVE = ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] as const;

export default function GroupQueuePage({ params }: PageProps<"/g/[groupId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <GroupQueue params={params} />
    </Suspense>
  );
}

async function GroupQueue({ params }: Pick<PageProps<"/g/[groupId]">, "params">) {
  const { groupId } = await params;
  const { group, user } = await requireMember(groupId);
  // Fecha votações vencidas depois de responder, sem atrasar a página.
  after(() => expireProposals(groupId));

  const games = await prisma.groupGame.findMany({
    where: { groupId },
    orderBy: { position: "asc" },
    include: {
      game: true,
      participants: { include: { user: { select: { id: true, name: true, image: true } } } },
      interest: { select: { userId: true } },
      proposals: { where: { status: "ABERTA", expiresAt: { gt: new Date() } }, select: { kind: true } },
    },
  });
  // Próxima jogatina agendada de cada jogo.
  const now = new Date();
  const upcoming = await prisma.gameSession.findMany({
    where: { groupId, status: "AGENDADA", startsAt: { gt: now } },
    orderBy: { startsAt: "asc" },
    select: { groupGameId: true, startsAt: true },
  });
  const played = await playedMinutesByGroupGame(games.map((g) => g.id));
  const nextSession = new Map<string, Date>();
  for (const s of upcoming) if (!nextSession.has(s.groupGameId)) nextSession.set(s.groupGameId, s.startsAt);
  const active = games.filter((g) => (ACTIVE as readonly string[]).includes(g.status));
  const done = games.filter((g) => !(ACTIVE as readonly string[]).includes(g.status));

  return (
    <div className="space-y-6">
      <section className="card space-y-2">
        <h2 className="font-semibold">Adicionar à fila do grupo</h2>
        <GameSearchForm action={addGroupGame} hidden={{ groupId }} />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Fila ({active.length})</h2>
        {active.length === 0 && (
          <p className="text-slate-400">Nenhum jogo na fila. Busque um jogo acima.</p>
        )}
        <ol className="space-y-2">
          {active.map((gg, i) => (
            <li key={gg.id} className="card flex items-center gap-3">
              <span className="w-6 text-center text-lg font-bold text-slate-500">{i + 1}</span>
              <Cover url={gg.game.coverUrl} name={gg.game.name} />
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={`/g/${groupId}/jogos/${gg.id}`} className="block truncate font-medium hover:underline">
                  {gg.game.name}
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={gg.status} />
                  <div className="flex -space-x-1">
                    {gg.participants.map((p) => (
                      <Avatar key={p.userId} name={p.user.name} image={p.user.image} size={22} />
                    ))}
                  </div>
                  <InterestButton
                    groupGameId={gg.id}
                    count={gg.interest.length}
                    mine={gg.interest.some((i) => i.userId === user.id)}
                    compact
                  />
                  {gg.proposals[0] && (
                    <Link href={`/g/${groupId}/jogos/${gg.id}`} className="text-xs text-amber-400 hover:underline">
                      🗳️ votação para {gg.proposals[0].kind === "REMOVER" ? "remover" : "dropar"}
                    </Link>
                  )}
                  {nextSession.has(gg.id) && (
                    <Link href={`/g/${groupId}/jogatinas`} className="text-xs text-emerald-400 hover:underline">
                      📅 {formatSessionDateRelative(nextSession.get(gg.id)!, now)}
                    </Link>
                  )}
                  {gg.participants.length < 2 && (
                    <span className="text-xs text-amber-400">precisa de mais participantes</span>
                  )}
                </div>
                {(() => {
                  const pr = computeProgress(gg.status, gg.estimatedHours, played.get(gg.id) ?? 0);
                  return pr.percent !== null ? <ProgressBar percent={pr.percent} /> : null;
                })()}
              </div>
              <div className="flex flex-col">
                <MoveButton id={gg.id} direction="up" disabled={i === 0} />
                <MoveButton id={gg.id} direction="down" disabled={i === active.length - 1} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-slate-400">Finalizados e dropados</h2>
          <ul className="space-y-2">
            {done.map((gg) => (
              <li key={gg.id} className="card flex items-center gap-3 opacity-80">
                <Cover url={gg.game.coverUrl} name={gg.game.name} />
                <Link href={`/g/${groupId}/jogos/${gg.id}`} className="flex-1 hover:underline">
                  {gg.game.name}
                </Link>
                <StatusBadge status={gg.status} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-2">
        <h2 className="font-semibold">Convidar amigos</h2>
        <InviteLink
          code={group.inviteCode}
          groupName={group.name}
          baseUrl={process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}
        />
      </section>
    </div>
  );
}

function MoveButton({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  return (
    <form action={moveGroupGame}>
      <input type="hidden" name="groupGameId" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        className="btn-icon"
        aria-label={direction === "up" ? "Subir na fila" : "Descer na fila"}
      >
        {direction === "up" ? "▲" : "▼"}
      </button>
    </form>
  );
}
