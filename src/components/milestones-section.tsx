import Link from "next/link";
import { syncAchievements } from "@/app/actions/achievements";
import { setGroupGameStatus } from "@/app/actions/group-games";
import { formatSessionDate } from "@/lib/datetime";
import type { Progress } from "@/lib/progress";
import { SyncAchievementsButton } from "./achievement-forms";
import { timeAgo } from "./ui";

export function MilestonesSection({
  groupId,
  groupGameId,
  status,
  progress,
  syncedAt,
}: {
  groupId: string;
  groupGameId: string;
  status: string;
  progress: Progress;
  syncedAt: Date | null;
}) {
  const editHref = `/g/${groupId}/jogos/${groupGameId}/marcos`;
  const { milestones } = progress;

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Marcos da história</h3>
        <Link href={editHref} className="link text-sm">
          {milestones.length ? "Editar marcos" : "Escolher marcos"}
        </Link>
      </div>

      {progress.finalReached && status !== "FINALIZADO" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500 p-3 text-sm">
          <span>🏁 O marco final foi alcançado. Marcar o jogo como Finalizado?</span>
          <form action={setGroupGameStatus}>
            <input type="hidden" name="groupGameId" value={groupGameId} />
            <input type="hidden" name="status" value="FINALIZADO" />
            <button type="submit" className="btn-primary">
              Marcar como Finalizado
            </button>
          </form>
        </div>
      )}

      {milestones.length === 0 ? (
        <p className="text-sm text-slate-400">
          Sem marcos, o progresso usa só o tempo jogado. Escolha as conquistas da Steam que mostram avanço na história.
        </p>
      ) : (
        <ol className="space-y-1 text-sm">
          {milestones.map((m) => {
            // Conquista oculta só mostra o nome depois de alcançada, para não estragar a história.
            const showName = m.passed || !m.hidden;
            return (
              <li key={m.id} className="flex items-start gap-2">
                <span aria-hidden className="w-5 text-center">
                  {m.reachedAt ? "✅" : m.passed ? "☑️" : "⬜"}
                </span>
                <div className="min-w-0">
                  <p className={m.passed ? "" : "text-slate-400"}>
                    {showName ? m.name : `Marco ${m.order} (oculto até ser alcançado)`}
                    {m.isFinal && <span className="ml-1 text-xs text-emerald-400">final</span>}
                  </p>
                  {m.reachedAt && (
                    <p className="text-xs text-slate-500">
                      {m.reachedBy} · {formatSessionDate(m.reachedAt)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {milestones.length > 0 && (
        <div className="space-y-1">
          <SyncAchievementsButton action={syncAchievements} groupGameId={groupGameId} />
          <p className="text-xs text-slate-500">
            {syncedAt ? `Última atualização ${timeAgo(syncedAt)}. ` : ""}
            Contam as conquistas desbloqueadas durante as jogatinas registradas, por quem estava presente. A Steam pode
            levar alguns minutos para mostrar conquistas novas.
          </p>
        </div>
      )}
    </section>
  );
}
