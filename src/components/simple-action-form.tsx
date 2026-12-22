"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/groups";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  name: string;
  placeholder: string;
  submitLabel: string;
  defaultValue?: string;
  maxLength?: number;
};

/** Formulário de um campo com mensagem de erro/sucesso vinda da action. */
export function SimpleActionForm(props: Props) {
  const [state, formAction, pending] = useActionState(props.action, undefined);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex gap-2">
        <input
          name={props.name}
          placeholder={props.placeholder}
          defaultValue={props.defaultValue}
          maxLength={props.maxLength}
          required
          className="input min-w-0 flex-1"
        />
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "…" : props.submitLabel}
        </button>
      </div>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
    </form>
  );
}
