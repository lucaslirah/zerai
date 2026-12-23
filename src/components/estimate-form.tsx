"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { FormState } from "@/app/actions/groups";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/**
 * Campo numérico com botão de editar: horas para zerar ou correção do
 * progresso. Começa aberto quando não há valor, a menos que `collapsed`.
 */
export function NumberFieldForm({
  action,
  idField,
  idValue,
  name,
  current,
  min,
  max,
  unit,
  placeholder,
  editLabel,
  emptyLabel,
  clearLabel,
  collapsed = false,
}: {
  action: Action;
  idField: string;
  idValue: string;
  name: string;
  current: number | null;
  min: number;
  max: number;
  unit: string;
  placeholder: string;
  editLabel: string;
  emptyLabel?: string;
  /** Mostra um botão para apagar o valor (enviando vazio). */
  clearLabel?: string;
  collapsed?: boolean;
}) {
  const [editing, setEditing] = useState(current === null && !collapsed);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) setEditing(false);
    return result;
  }, undefined);

  function submit(fd: FormData) {
    startTransition(() => formAction(fd));
  }
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submit(new FormData(e.currentTarget));
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-icon" onClick={() => setEditing(true)}>
          {current === null && emptyLabel ? emptyLabel : editLabel}
        </button>
        {clearLabel && current !== null && (
          <button
            type="button"
            className="btn-icon"
            disabled={pending}
            onClick={() => {
              const fd = new FormData();
              fd.set(idField, idValue);
              fd.set(name, "");
              submit(fd);
            }}
          >
            {clearLabel}
          </button>
        )}
        {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-1">
      <input type="hidden" name={idField} value={idValue} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          name={name}
          min={min}
          max={max}
          required
          defaultValue={current ?? ""}
          placeholder={placeholder}
          aria-label={editLabel}
          className="input w-24"
        />
        <span className="text-sm">{unit}</span>
        <button type="submit" disabled={pending} className="btn-primary">
          Salvar
        </button>
        <button type="button" className="btn-icon" onClick={() => setEditing(false)}>
          Cancelar
        </button>
      </div>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
    </form>
  );
}
