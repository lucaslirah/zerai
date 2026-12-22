"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";
import type { FormState } from "@/app/actions/groups";

type Option = { id: string; name: string };
type Action = (state: FormState, formData: FormData) => Promise<FormState>;

function Messages({ state }: { state: FormState }) {
  return (
    <>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
    </>
  );
}

/**
 * Envia sem o reset automático do React 19, que apagaria o que a pessoa
 * digitou quando a action devolve um erro.
 */
function submitKeepingValues(formAction: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };
}

/** Jogo fixo (página do jogo) ou escolhido numa lista (página de jogatinas). */
function GameField({ games, groupGameId }: { games?: Option[]; groupGameId?: string }) {
  if (groupGameId) return <input type="hidden" name="groupGameId" value={groupGameId} />;
  return (
    <label className="block space-y-1">
      <span className="text-sm text-slate-400">Jogo</span>
      <select name="groupGameId" required className="input w-full" defaultValue="">
        <option value="" disabled>
          Escolha um jogo da fila
        </option>
        {games?.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ScheduleSessionForm({
  action,
  games,
  groupGameId,
}: {
  action: Action;
  games?: Option[];
  groupGameId?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) formRef.current?.reset();
    return result;
  }, undefined);

  return (
    <form ref={formRef} onSubmit={submitKeepingValues(formAction)} className="space-y-3">
      <GameField games={games} groupGameId={groupGameId} />
      <label className="block space-y-1">
        <span className="text-sm text-slate-400">Data e hora (horário de Brasília)</span>
        <input type="datetime-local" name="startsAt" required className="input w-full" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-slate-400">Observação (opcional)</span>
        <input name="notes" maxLength={200} placeholder="Ex.: continuar do capítulo 4" className="input w-full" />
      </label>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Agendando…" : "Agendar"}
      </button>
      <Messages state={state} />
    </form>
  );
}

/**
 * Registra a duração e quem jogou. Com sessionId, fecha uma jogatina agendada;
 * sem ele, cria uma jogatina avulsa que já aconteceu.
 */
export function RegisterSessionForm({
  action,
  members,
  defaultPlayers,
  sessionId,
  games,
  groupGameId,
}: {
  action: Action;
  members: Option[];
  defaultPlayers: string[];
  sessionId?: string;
  games?: Option[];
  groupGameId?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const checked = new Set(defaultPlayers);

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-3">
      {sessionId ? (
        <input type="hidden" name="sessionId" value={sessionId} />
      ) : (
        <>
          <GameField games={games} groupGameId={groupGameId} />
          <label className="block space-y-1">
            <span className="text-sm text-slate-400">Quando começou (horário de Brasília)</span>
            <input type="datetime-local" name="startsAt" required className="input w-full" />
          </label>
        </>
      )}
      <fieldset className="space-y-1">
        <legend className="text-sm text-slate-400">Duração</legend>
        <div className="flex items-center gap-2">
          <input type="number" name="hours" min={0} max={24} defaultValue={2} aria-label="Horas" className="input w-20" />
          <span className="text-sm">h</span>
          <input type="number" name="minutes" min={0} max={59} step={5} defaultValue={0} aria-label="Minutos" className="input w-20" />
          <span className="text-sm">min</span>
        </div>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="text-sm text-slate-400">Quem jogou</legend>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1 text-sm has-checked:border-emerald-500 has-checked:bg-emerald-900/40">
              <input type="checkbox" name="players" value={m.id} defaultChecked={checked.has(m.id)} className="accent-emerald-600" />
              {m.name}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Registrando…" : "Registrar"}
      </button>
      <Messages state={state} />
    </form>
  );
}
