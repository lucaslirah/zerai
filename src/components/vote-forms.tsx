"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { FormState } from "@/app/actions/groups";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/** Abre uma votação para dropar ou remover o jogo. */
export function OpenProposalForm({
  action,
  groupGameId,
  canDrop,
}: {
  action: Action;
  groupGameId: string;
  canDrop: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="groupGameId" value={groupGameId} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">O que propor</legend>
        {canDrop && (
          <label className="flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1 text-sm has-checked:border-emerald-500 has-checked:bg-emerald-900/40">
            <input type="radio" name="kind" value="DROPAR" defaultChecked className="accent-emerald-600" />
            Dropar (fica no histórico e pode voltar)
          </label>
        )}
        <label className="flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1 text-sm has-checked:border-emerald-500 has-checked:bg-emerald-900/40">
          <input type="radio" name="kind" value="REMOVER" defaultChecked={!canDrop} className="accent-emerald-600" />
          Remover do grupo
        </label>
      </fieldset>
      <input name="reason" maxLength={200} placeholder="Motivo (opcional)" className="input w-full" />
      <button type="submit" disabled={pending} className="btn-secondary">
        {pending ? "Abrindo…" : "Abrir votação"}
      </button>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
    </form>
  );
}
