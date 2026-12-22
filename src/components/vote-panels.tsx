import { openProposal, toggleInterest, voteProposal } from "@/app/actions/votes";
import { formatSessionDate } from "@/lib/datetime";
import { PROPOSAL_DAYS, votesNeeded } from "@/lib/proposals";
import { OpenProposalForm } from "./vote-forms";
import { Avatar } from "./ui";

type Person = { id: string; name: string; image: string | null };

/** Botão "👍 Tenho interesse" com a contagem. */
export function InterestButton({
  groupGameId,
  count,
  mine,
  compact = false,
}: {
  groupGameId: string;
  count: number;
  mine: boolean;
  compact?: boolean;
}) {
  return (
    <form action={toggleInterest}>
      <input type="hidden" name="groupGameId" value={groupGameId} />
      <button
        type="submit"
        aria-pressed={mine}
        title={mine ? "Tirar meu interesse" : "Tenho interesse"}
        className={`rounded-full border px-2 py-0.5 text-xs ${
          mine ? "border-emerald-500 bg-emerald-900/40" : "border-slate-700 hover:bg-slate-800"
        }`}
      >
        👍 {compact ? count : `Tenho interesse · ${count}`}
      </button>
    </form>
  );
}

export function InterestSection({
  groupGameId,
  people,
  userId,
}: {
  groupGameId: string;
  people: Person[];
  userId: string;
}) {
  return (
    <section className="card space-y-2">
      <h3 className="font-semibold">Interesse</h3>
      <div className="flex flex-wrap items-center gap-2">
        <InterestButton groupGameId={groupGameId} count={people.length} mine={people.some((p) => p.id === userId)} />
        {people.map((p) => (
          <span key={p.id} className="flex items-center gap-1 text-sm">
            <Avatar name={p.name} image={p.image} size={20} />
            {p.name}
          </span>
        ))}
      </div>
      <p className="text-xs text-slate-500">Mostra quem quer jogar. A ordem da fila continua sendo definida à mão.</p>
    </section>
  );
}

type OpenProposal = {
  id: string;
  kind: "REMOVER" | "DROPAR";
  reason: string | null;
  expiresAt: Date;
  createdBy: { name: string };
  votes: { userId: string; inFavor: boolean; user: Person }[];
};

export function ProposalSection({
  groupGameId,
  proposal,
  voters,
  userId,
  isDropped,
}: {
  groupGameId: string;
  proposal: OpenProposal | null;
  voters: Person[];
  userId: string;
  isDropped: boolean;
}) {
  const voterIds = new Set(voters.map((v) => v.id));
  const needed = votesNeeded(voters.length);

  if (!proposal) {
    return (
      <section className="card space-y-2">
        <h3 className="font-semibold">Votação para dropar ou remover</h3>
        <p className="text-xs text-slate-500">
          Votam os participantes do jogo. É aprovada com mais da metade dos votos ({needed} de {voters.length}) e
          expira em {PROPOSAL_DAYS} dias.
        </p>
        <OpenProposalForm action={openProposal} groupGameId={groupGameId} canDrop={!isDropped} />
      </section>
    );
  }

  const valid = proposal.votes.filter((v) => voterIds.has(v.userId));
  const inFavor = valid.filter((v) => v.inFavor);
  const against = valid.filter((v) => !v.inFavor);
  const mine = valid.find((v) => v.userId === userId);
  const canVote = voterIds.has(userId);
  const pending = voters.filter((v) => !valid.some((x) => x.userId === v.id));

  return (
    <section className="card space-y-3 border-amber-500/60">
      <h3 className="font-semibold">
        🗳️ Votação aberta para {proposal.kind === "REMOVER" ? "remover do grupo" : "dropar"}
      </h3>
      <p className="text-sm text-slate-400">
        Aberta por {proposal.createdBy.name} · termina {formatSessionDate(proposal.expiresAt)}
      </p>
      {proposal.reason && <p className="text-sm">“{proposal.reason}”</p>}
      <p className="text-sm">
        <span className="font-medium">{inFavor.length} a favor</span> · {against.length} contra · precisa de{" "}
        {needed} de {voters.length}
      </p>
      <div className="space-y-1 text-sm">
        {[
          ["A favor", inFavor.map((v) => v.user)],
          ["Contra", against.map((v) => v.user)],
          ["Faltam votar", pending],
        ].map(([label, list]) =>
          (list as Person[]).length > 0 ? (
            <div key={label as string} className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">{label as string}:</span>
              {(list as Person[]).map((p) => (
                <span key={p.id} className="flex items-center gap-1">
                  <Avatar name={p.name} image={p.image} size={20} />
                  {p.name}
                </span>
              ))}
            </div>
          ) : null,
        )}
      </div>
      {canVote ? (
        <div className="flex gap-2">
          {(["sim", "nao"] as const).map((v) => {
            const active = mine ? mine.inFavor === (v === "sim") : false;
            return (
              <form key={v} action={voteProposal}>
                <input type="hidden" name="proposalId" value={proposal.id} />
                <input type="hidden" name="vote" value={v} />
                <button type="submit" disabled={active} className={active ? "btn-primary" : "btn-secondary"}>
                  {v === "sim" ? "A favor" : "Contra"}
                </button>
              </form>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-500">Só os participantes do jogo votam.</p>
      )}
    </section>
  );
}
