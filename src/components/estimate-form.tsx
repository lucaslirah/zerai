"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { FormState } from "@/app/actions/groups";

/** Campo de horas para zerar, com o botão de editar. */
export function EstimateForm({
  action,
  groupGameId,
  current,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  groupGameId: string;
  current: number | null;
}) {
  const [editing, setEditing] = useState(current === null);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok && fd.get("estimatedHours")) setEditing(false);
    return result;
  }, undefined);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  if (!editing) {
    return (
      <button type="button" className="btn-icon" onClick={() => setEditing(true)}>
        Editar tempo
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-1">
      <input type="hidden" name="groupGameId" value={groupGameId} />
      <div className="flex items-center gap-2">
        <input
          type="number"
          name="estimatedHours"
          min={1}
          max={1000}
          defaultValue={current ?? ""}
          placeholder="Ex.: 30"
          aria-label="Horas para zerar"
          className="input w-24"
        />
        <span className="text-sm">horas</span>
        <button type="submit" disabled={pending} className="btn-primary">
          Salvar
        </button>
        {current !== null && (
          <button type="button" className="btn-icon" onClick={() => setEditing(false)}>
            Cancelar
          </button>
        )}
      </div>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
    </form>
  );
}
