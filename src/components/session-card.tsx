import Link from "next/link";
import { cancelSession, registerSession, setRsvp } from "@/app/actions/sessions";
import { formatDuration, formatSessionDateRelative } from "@/lib/datetime";
import { RSVPS, RSVP_LABEL } from "@/lib/labels";
import { whatsappLink, type SessionWithDetails } from "@/lib/sessions";
import { RegisterSessionForm } from "./session-forms";
import { Avatar, Cover } from "./ui";

type Props = {
  session: SessionWithDetails;
  userId: string;
  members: { id: string; name: string }[];
  /** Na página do jogo, o nome do jogo já aparece no topo. */
  showGame?: boolean;
  now: Date;
};

function People({ label, people }: { label: string; people: SessionWithDetails["attendances"] }) {
  if (people.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-slate-400">{label}:</span>
      {people.map((a) => (
        <span key={a.userId} className="flex items-center gap-1">
          <Avatar name={a.user.name} image={a.user.image} size={20} />
          {a.user.name}
        </span>
      ))}
    </div>
  );
}

export function SessionCard({ session: s, userId, members, showGame = true, now }: Props) {
  const mine = s.attendances.find((a) => a.userId === userId)?.rsvp ?? null;
  const started = s.startsAt.getTime() <= now.getTime();
  const gameHref = `/g/${s.groupId}/jogos/${s.groupGameId}`;

  return (
    <article className="card space-y-3">
      <div className="flex items-center gap-3">
        {showGame && <Cover url={s.groupGame.game.coverUrl} name={s.groupGame.game.name} />}
        <div className="min-w-0 flex-1 space-y-1">
          {showGame && (
            <Link href={gameHref} className="block truncate font-medium hover:underline">
              {s.groupGame.game.name}
            </Link>
          )}
          <p className="text-sm">
            <span className="font-medium">{formatSessionDateRelative(s.startsAt, now)}</span>
            {s.status === "REALIZADA" && s.durationMinutes && (
              <span className="text-slate-400"> · jogaram {formatDuration(s.durationMinutes)}</span>
            )}
          </p>
          {s.status === "CANCELADA" && <span className="text-xs text-rose-400">Cancelada</span>}
          {s.status === "AGENDADA" && started && (
            <span className="text-xs text-amber-400">Aguardando registro</span>
          )}
        </div>
      </div>

      {s.notes && <p className="text-sm text-slate-300">{s.notes}</p>}

      {s.status === "REALIZADA" ? (
        <People label="Jogaram" people={s.attendances.filter((a) => a.attended)} />
      ) : (
        <div className="space-y-1">
          <People label="Vão" people={s.attendances.filter((a) => a.rsvp === "VOU")} />
          <People label="Talvez" people={s.attendances.filter((a) => a.rsvp === "TALVEZ")} />
          <People label="Não vão" people={s.attendances.filter((a) => a.rsvp === "NAO_VOU")} />
        </div>
      )}

      {s.status === "AGENDADA" && !started && (
        <div className="flex flex-wrap items-center gap-2">
          {RSVPS.map((r) => (
            <form key={r} action={setRsvp}>
              <input type="hidden" name="sessionId" value={s.id} />
              <input type="hidden" name="rsvp" value={r} />
              <button type="submit" disabled={mine === r} className={mine === r ? "btn-primary" : "btn-secondary"}>
                {RSVP_LABEL[r]}
              </button>
            </form>
          ))}
          <a href={whatsappLink(s)} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            Enviar no WhatsApp
          </a>
        </div>
      )}

      {s.status === "AGENDADA" && (
        <div className="flex flex-wrap items-start gap-2">
          {started && (
            <details className="w-full rounded-lg border border-slate-700 p-3" open>
              <summary className="cursor-pointer text-sm font-medium">Registrar como jogada</summary>
              <div className="pt-3">
                <RegisterSessionForm
                  action={registerSession}
                  sessionId={s.id}
                  members={members}
                  defaultPlayers={s.attendances.filter((a) => a.rsvp === "VOU").map((a) => a.userId)}
                />
              </div>
            </details>
          )}
          <form action={cancelSession}>
            <input type="hidden" name="sessionId" value={s.id} />
            <button type="submit" className="btn-icon text-rose-400">
              Cancelar jogatina
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
