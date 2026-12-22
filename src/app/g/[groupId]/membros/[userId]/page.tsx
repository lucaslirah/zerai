import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { addUserGame, moveUserGame, removeUserGame, setUserGameCover, setUserGameStatus } from "@/app/actions/user-games";
import { CoverPicker } from "@/components/cover-picker";
import { ALL_STATUSES, STATUS_LABEL } from "@/lib/labels";
import { GameSearchForm } from "@/components/game-search-form";
import { Cover, Loading, StatusBadge } from "@/components/ui";

type Props = PageProps<"/g/[groupId]/membros/[userId]">;

const ACTIVE = ["QUERO_JOGAR", "JOGANDO", "PAUSADO"];

export default function MemberListPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberList params={params} />
    </Suspense>
  );
}

async function MemberList({ params }: Pick<Props, "params">) {
  const { groupId, userId } = await params;
  const { user: me } = await requireMember(groupId);

  // Só mostra listas de quem também é membro deste grupo.
  const membership = await prisma.membership.findUnique({
    where: { groupId_userId: { groupId, userId } },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!membership) notFound();

  const owner = membership.user;
  const isMe = owner.id === me.id;
  const games = await prisma.userGame.findMany({
    where: { userId: owner.id },
    orderBy: { position: "asc" },
    include: { game: true },
  });
  const active = games.filter((g) => ACTIVE.includes(g.status));
  const done = games.filter((g) => !ACTIVE.includes(g.status));

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold">{isMe ? "Minha lista" : `Lista de ${owner.name}`}</h2>

      {isMe && (
        <section className="card space-y-2">
          <h3 className="font-semibold">Adicionar à minha lista</h3>
          <GameSearchForm action={addUserGame} />
        </section>
      )}

      <section className="space-y-2">
        <h3 className="font-semibold">Prioridades ({active.length})</h3>
        {active.length === 0 && <p className="text-slate-400">Nenhum jogo na lista.</p>}
        <ol className="space-y-2">
          {active.map((ug, i) => (
            <li key={ug.id} className="card flex items-center gap-3">
              <span className="w-6 text-center text-lg font-bold text-slate-500">{i + 1}</span>
              <Cover url={ug.game.coverUrl} name={ug.game.name} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium">{ug.game.name}</p>
                {isMe ? <StatusSelect id={ug.id} current={ug.status} /> : <StatusBadge status={ug.status} />}
                {isMe && !ug.game.steamAppId && (
                  <CoverPicker
                    action={setUserGameCover}
                    idField="userGameId"
                    idValue={ug.id}
                    gameName={ug.game.name}
                    hasCover={!!ug.game.coverUrl}
                  />
                )}
              </div>
              {isMe && (
                <div className="flex flex-col">
                  <MoveButton id={ug.id} direction="up" disabled={i === 0} />
                  <MoveButton id={ug.id} direction="down" disabled={i === active.length - 1} />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      {done.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-400">Finalizados e dropados</h3>
          <ul className="space-y-2">
            {done.map((ug) => (
              <li key={ug.id} className="card flex items-center gap-3 opacity-80">
                <Cover url={ug.game.coverUrl} name={ug.game.name} />
                <p className="flex-1">{ug.game.name}</p>
                {isMe ? <StatusSelect id={ug.id} current={ug.status} /> : <StatusBadge status={ug.status} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StatusSelect({ id, current }: { id: string; current: (typeof ALL_STATUSES)[number] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ALL_STATUSES.map((s) => (
        <form key={s} action={setUserGameStatus}>
          <input type="hidden" name="userGameId" value={id} />
          <input type="hidden" name="status" value={s} />
          <button
            type="submit"
            disabled={s === current}
            className={`rounded-full px-2 py-0.5 text-xs ${
              s === current ? "bg-emerald-600 text-white" : "border border-slate-700 text-slate-400 hover:bg-slate-800"
            }`}
          >
            {STATUS_LABEL[s]}
          </button>
        </form>
      ))}
      <form action={removeUserGame}>
        <input type="hidden" name="userGameId" value={id} />
        <button type="submit" className="btn-icon text-xs text-rose-400" aria-label="Remover da lista">
          Remover
        </button>
      </form>
    </div>
  );
}

function MoveButton({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  return (
    <form action={moveUserGame}>
      <input type="hidden" name="userGameId" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        className="btn-icon"
        aria-label={direction === "up" ? "Subir na lista" : "Descer na lista"}
      >
        {direction === "up" ? "▲" : "▼"}
      </button>
    </form>
  );
}
