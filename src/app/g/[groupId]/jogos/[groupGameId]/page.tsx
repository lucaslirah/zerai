import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { setEstimatedHours, setGroupGameCover, setGroupGameStatus, setProgressOverride, toggleParticipant } from "@/app/actions/group-games";
import { groupGameProgress, howLongToBeatUrl, TIME_CAP } from "@/lib/progress";
import { MilestonesSection } from "@/components/milestones-section";
import { NumberFieldForm } from "@/components/estimate-form";
import { CoverPicker } from "@/components/cover-picker";
import { restoreGroupGame } from "@/app/actions/votes";
import { after } from "next/server";
import { expireProposals } from "@/lib/proposals";
import { InterestSection, ProposalSection } from "@/components/vote-panels";
import { registerSession, scheduleSession } from "@/app/actions/sessions";
import { findSessions, groupMembers } from "@/lib/sessions";
import { formatDuration } from "@/lib/datetime";
import { SessionCard } from "@/components/session-card";
import { RegisterSessionForm, ScheduleSessionForm } from "@/components/session-forms";
import { GROUP_EDITABLE_STATUSES, STATUS_LABEL, describeActivity } from "@/lib/labels";
import { steamStoreUrl } from "@/lib/steam";
import { Avatar, Loading, ProgressBar, StatusBadge, timeAgo } from "@/components/ui";

type Props = PageProps<"/g/[groupId]/jogos/[groupGameId]">;

export default function GroupGamePage({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <GroupGameDetail params={params} />
    </Suspense>
  );
}

async function GroupGameDetail({ params }: Pick<Props, "params">) {
  const { groupId, groupGameId } = await params;
  const { user } = await requireMember(groupId);
  // Fecha votações vencidas depois de responder, sem atrasar a página.
  after(() => expireProposals(groupId));

  const gg = await prisma.groupGame.findFirst({
    where: { id: groupGameId, groupId },
    include: {
      game: true,
      createdBy: { select: { name: true } },
      participants: { select: { userId: true } },
    },
  });
  if (!gg) notFound();

  const [members, history] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId },
      orderBy: { joinedAt: "asc" },
      include: { user: { select: { id: true, name: true, image: true } } },
    }),
    prisma.activity.findMany({
      where: { groupId, entityId: gg.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { actor: { select: { name: true } } },
    }),
  ]);
  const participantIds = new Set(gg.participants.map((p) => p.userId));
  const now = new Date();
  const [sessions, memberOptions, played] = await Promise.all([
    findSessions({ groupGameId: gg.id, status: { in: ["AGENDADA", "REALIZADA"] } }, "desc", 20),
    groupMembers(groupId),
    prisma.gameSession.aggregate({
      where: { groupGameId: gg.id, status: "REALIZADA" },
      _sum: { durationMinutes: true },
      _count: true,
    }),
  ]);
  const openSessions = sessions.filter((s) => s.status === "AGENDADA").reverse();
  const pastSessions = sessions.filter((s) => s.status === "REALIZADA").slice(0, 5);
  const isActive = ["QUERO_JOGAR", "JOGANDO", "PAUSADO"].includes(gg.status);
  const progress = await groupGameProgress(gg.id);
  const reachedCount = progress.milestones.filter((m) => m.passed).length;
  const person = { select: { id: true, name: true, image: true } } as const;
  const [interest, proposal] = await Promise.all([
    prisma.interestVote.findMany({ where: { groupGameId: gg.id }, orderBy: { createdAt: "asc" }, include: { user: person } }),
    prisma.gameProposal.findFirst({
      where: { groupGameId: gg.id, status: "ABERTA", expiresAt: { gt: now } },
      include: { createdBy: { select: { name: true } }, votes: { include: { user: person } } },
    }),
  ]);
  // Votam os participantes; sem participantes, todos os membros.
  const voters = (participantIds.size > 0 ? members.filter((m) => participantIds.has(m.userId)) : members).map((m) => m.user);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row">
        {gg.game.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={gg.game.coverUrl} alt="" className="w-full rounded-lg sm:w-72" />
        )}
        <div className="space-y-2">
          <h2 className="text-xl font-bold">{gg.game.name}</h2>
          <StatusBadge status={gg.status} />
          <p className="text-sm text-slate-400">
            Adicionado por {gg.createdBy.name} {timeAgo(gg.createdAt)}
          </p>
          {gg.game.steamAppId && (
            <a href={steamStoreUrl(gg.game.steamAppId)} target="_blank" rel="noopener noreferrer" className="link text-sm">
              Ver na Steam
            </a>
          )}
          <div className="space-y-2 rounded-lg border border-slate-800 p-3">
            <p className="text-sm font-medium">Progresso</p>
            {progress.percent !== null ? (
              <>
                <ProgressBar percent={progress.percent} />
                {progress.basis === "manual" && (
                  <p className="text-xs text-amber-400">Corrigido à mão pelo grupo. O cálculo automático está pausado.</p>
                )}
                {progress.basis === "marcos" && (
                  <p className="text-xs text-slate-400">
                    Pelos marcos: {reachedCount} de {progress.milestones.length}
                    {!progress.estimatedHours && progress.percent < 100 ? ". Informe o tempo para zerar para o progresso avançar entre os marcos." : ""}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-400">Informe o tempo para zerar para calcular o progresso.</p>
            )}
            <p className="text-xs text-slate-400">
              {formatDuration(progress.playedMinutes)} jogadas em grupo
              {progress.estimatedHours ? ` de ${progress.estimatedHours}h estimadas` : ""}
              {progress.basis === "tempo" && progress.percent === TIME_CAP
                ? `. O progresso para em ${TIME_CAP}% até o grupo marcar como Finalizado.`
                : ""}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <NumberFieldForm
                action={setEstimatedHours}
                idField="groupGameId"
                idValue={gg.id}
                name="estimatedHours"
                current={gg.estimatedHours}
                min={1}
                max={1000}
                unit="horas"
                placeholder="Ex.: 30"
                editLabel="Editar tempo"
              />
              {gg.status !== "FINALIZADO" && (
                <NumberFieldForm
                  action={setProgressOverride}
                  idField="groupGameId"
                  idValue={gg.id}
                  name="progress"
                  current={gg.progressOverride}
                  min={0}
                  max={100}
                  unit="%"
                  placeholder="Ex.: 60"
                  editLabel="Corrigir progresso"
                  clearLabel="Voltar ao cálculo automático"
                  collapsed
                />
              )}
              <a href={howLongToBeatUrl(gg.game.name)} target="_blank" rel="noopener noreferrer" className="link text-xs">
                Ver tempo na HowLongToBeat
              </a>
            </div>
          </div>
          {!gg.game.steamAppId && (
            <CoverPicker
              action={setGroupGameCover}
              idField="groupGameId"
              idValue={gg.id}
              gameName={gg.game.name}
              hasCover={!!gg.game.coverUrl}
            />
          )}
        </div>
      </div>

      <section className="card space-y-2">
        <h3 className="font-semibold">Status</h3>
        {gg.status === "DROPADO" ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-slate-400">Dropado por votação do grupo.</p>
            <form action={restoreGroupGame}>
              <input type="hidden" name="groupGameId" value={gg.id} />
              <button type="submit" className="btn-secondary">
                Voltar para a fila
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {GROUP_EDITABLE_STATUSES.map((s) => (
              <form key={s} action={setGroupGameStatus}>
                <input type="hidden" name="groupGameId" value={gg.id} />
                <input type="hidden" name="status" value={s} />
                <button
                  type="submit"
                  disabled={s === gg.status}
                  className={s === gg.status ? "btn-primary" : "btn-secondary"}
                >
                  {STATUS_LABEL[s]}
                </button>
              </form>
            ))}
          </div>
        )}
        {gg.status !== "DROPADO" && <p className="text-xs text-slate-500">Para dropar ou remover, abra uma votação mais abaixo.</p>}
      </section>

      <section className="card space-y-2">
        <h3 className="font-semibold">Participantes ({participantIds.size})</h3>
        <p className="text-xs text-slate-500">Clique para incluir ou tirar alguém deste jogo.</p>
        <div className="flex flex-wrap gap-2">
          {members.map(({ user }) => {
            const on = participantIds.has(user.id);
            return (
              <form key={user.id} action={toggleParticipant}>
                <input type="hidden" name="groupGameId" value={gg.id} />
                <input type="hidden" name="userId" value={user.id} />
                <button
                  type="submit"
                  className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${
                    on ? "border-emerald-500 bg-emerald-900/40" : "border-slate-700 opacity-60"
                  }`}
                >
                  <Avatar name={user.name} image={user.image} size={20} />
                  {user.name}
                  <span>{on ? "✓" : "+"}</span>
                </button>
              </form>
            );
          })}
        </div>
      </section>

      {gg.game.steamAppId && (
        <MilestonesSection
          groupId={groupId}
          groupGameId={gg.id}
          status={gg.status}
          progress={progress}
          syncedAt={gg.achievementsSyncedAt}
        />
      )}

      <InterestSection groupGameId={gg.id} people={interest.map((i) => i.user)} userId={user.id} />
      <section className="space-y-2">
        <h3 className="font-semibold">Jogatinas</h3>
        <p className="text-sm text-slate-400">
          {played._count === 0
            ? "Nenhuma jogatina registrada ainda."
            : `${played._count} ${played._count === 1 ? "jogatina" : "jogatinas"} · ${formatDuration(played._sum.durationMinutes ?? 0)} jogadas em grupo`}
        </p>
        {openSessions.map((s) => (
          <SessionCard key={s.id} session={s} userId={user.id} members={memberOptions} showGame={false} now={now} />
        ))}
        {isActive && (
          <details className="card" open={openSessions.length === 0}>
            <summary className="cursor-pointer font-medium">Agendar jogatina</summary>
            <div className="space-y-3 pt-3">
              <ScheduleSessionForm action={scheduleSession} groupGameId={gg.id} />
              <details className="rounded-lg border border-slate-700 p-3">
                <summary className="cursor-pointer text-sm font-medium">Registrar uma jogatina que já aconteceu</summary>
                <div className="pt-3">
                  <RegisterSessionForm
                    action={registerSession}
                    groupGameId={gg.id}
                    members={memberOptions}
                    defaultPlayers={[...participantIds]}
                  />
                </div>
              </details>
            </div>
          </details>
        )}
        {pastSessions.map((s) => (
          <SessionCard key={s.id} session={s} userId={user.id} members={memberOptions} showGame={false} now={now} />
        ))}
      </section>

      <ProposalSection
        groupGameId={gg.id}
        proposal={proposal}
        voters={voters}
        userId={user.id}
        isDropped={gg.status === "DROPADO"}
      />
      <section className="card space-y-2">
        <h3 className="font-semibold">Histórico deste jogo</h3>
        <ul className="space-y-1 text-sm">
          {history.map((a) => (
            <li key={a.id}>
              <span className="font-medium">{a.actor.name}</span> {describeActivity(a)}{" "}
              <span className="text-slate-500">· {timeAgo(a.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
