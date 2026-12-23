import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { saveMilestones } from "@/app/actions/achievements";
import { gameAchievements, suggestMilestones, type GameAchievement } from "@/lib/achievements";
import { MilestonePicker } from "@/components/achievement-forms";
import { Loading } from "@/components/ui";

type Props = PageProps<"/g/[groupId]/jogos/[groupGameId]/marcos">;

export default function MilestonesPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Milestones params={params} />
    </Suspense>
  );
}

async function Milestones({ params }: Pick<Props, "params">) {
  const { groupId, groupGameId } = await params;
  await requireMember(groupId);
  const gg = await prisma.groupGame.findFirst({
    where: { id: groupGameId, groupId },
    include: { game: true, milestones: { orderBy: { order: "asc" } } },
  });
  if (!gg || !gg.game.steamAppId) notFound();
  const back = `/g/${groupId}/jogos/${gg.id}`;

  let achievements: GameAchievement[] = [];
  let error: string | null = null;
  try {
    achievements = await gameAchievements(gg.game.steamAppId);
  } catch {
    error = "A Steam não respondeu. Tente de novo em instantes.";
  }

  const suggestion = suggestMilestones(achievements);
  const hasSaved = gg.milestones.length > 0;
  const initialSelected = hasSaved ? gg.milestones.map((m) => m.apiName) : suggestion.apiNames;
  const initialFinal = hasSaved
    ? (gg.milestones.find((m) => m.isFinal)?.apiName ?? null)
    : suggestion.finalApiName;

  return (
    <div className="space-y-4">
      <Link href={back} className="link text-sm">
        ← Voltar para {gg.game.name}
      </Link>
      <h2 className="text-xl font-bold">Marcos da história</h2>
      <div className="space-y-1 text-sm text-slate-400">
        <p>
          Marque as conquistas que mostram avanço na história, como fim de capítulo ou de ato, e qual delas é o final.
          O progresso conta os marcos alcançados nas jogatinas do grupo.
        </p>
        <p>
          A lista vai da conquista mais comum para a mais rara, que costuma ser a ordem da história. Os marcos são
          salvos nessa ordem, com o final por último.
        </p>
        {!hasSaved && suggestion.apiNames.length > 0 && (
          <p className="text-emerald-400">Já deixei marcadas as conquistas que parecem de história. Confira antes de salvar.</p>
        )}
        {!hasSaved && suggestion.apiNames.length === 0 && achievements.length > 0 && (
          <p className="text-amber-400">
            Não achei conquistas de história pela descrição. Muitos jogos escondem essas conquistas; toque nas ocultas
            para ver o nome.
          </p>
        )}
      </div>
      {error && <p className="text-rose-400">{error}</p>}
      {!error && achievements.length === 0 && (
        <p className="text-slate-400">Este jogo não tem conquistas na Steam. O progresso usa o tempo jogado.</p>
      )}
      {achievements.length > 0 && (
        <MilestonePicker
          action={saveMilestones}
          groupGameId={gg.id}
          achievements={achievements.map((a) => ({
            apiName: a.apiName,
            name: a.name,
            description: a.description,
            hidden: a.hidden,
            icon: a.icon,
            globalPercent: a.globalPercent,
          }))}
          initialSelected={initialSelected}
          initialFinal={initialFinal}
        />
      )}
    </div>
  );
}
