"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { FormState } from "@/app/actions/groups";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

function useAction(action: Action) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };
  return { state, pending, onSubmit };
}

export function SyncAchievementsButton({ action, groupGameId }: { action: Action; groupGameId: string }) {
  const { state, pending, onSubmit } = useAction(action);
  return (
    <form onSubmit={onSubmit} className="space-y-1">
      <input type="hidden" name="groupGameId" value={groupGameId} />
      <button type="submit" disabled={pending} className="btn-secondary">
        {pending ? "Buscando na Steam…" : "Atualizar conquistas"}
      </button>
      {state?.error && <p className="text-sm text-amber-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
    </form>
  );
}

/** Botão que roda uma action sem campos e mostra a mensagem de volta. */
export function ActionButton({ action, label, pendingLabel }: { action: Action; label: string; pendingLabel: string }) {
  const { state, pending, onSubmit } = useAction(action);
  return (
    <form onSubmit={onSubmit} className="space-y-1">
      <button type="submit" disabled={pending} className="btn-secondary">
        {pending ? pendingLabel : label}
      </button>
      {state?.error && <p className="text-sm text-amber-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
    </form>
  );
}

export type PickerAchievement = {
  apiName: string;
  name: string;
  description: string | null;
  hidden: boolean;
  icon: string | null;
  globalPercent: number | null;
};

/**
 * Lista de conquistas para escolher os marcos. Conquistas ocultas ficam com o
 * nome escondido até a pessoa tocar, para não estragar a história.
 */
export function MilestonePicker({
  action,
  groupGameId,
  achievements,
  initialSelected,
  initialFinal,
}: {
  action: Action;
  groupGameId: string;
  achievements: PickerAchievement[];
  initialSelected: string[];
  initialFinal: string | null;
}) {
  const { state, pending, onSubmit } = useAction(action);
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [final, setFinal] = useState<string | null>(initialFinal);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());

  function toggle(api: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(api)) {
        next.delete(api);
        if (final === api) setFinal(null);
      } else {
        next.add(api);
      }
      return next;
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="groupGameId" value={groupGameId} />
      {final && <input type="hidden" name="final" value={final} />}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/95 p-3">
        <span className="text-sm">
          {selected.size} {selected.size === 1 ? "marco" : "marcos"}
          {final ? "" : selected.size > 0 ? " · falta escolher o final" : ""}
        </span>
        <button type="submit" disabled={pending || (selected.size > 0 && !final)} className="btn-primary">
          {pending ? "Salvando…" : "Salvar marcos"}
        </button>
        {state?.error && <p className="w-full text-sm text-rose-400">{state.error}</p>}
      </div>

      <ul className="space-y-2">
        {achievements.map((a) => {
          const on = selected.has(a.apiName);
          const hide = a.hidden && !revealed.has(a.apiName);
          return (
            <li
              key={a.apiName}
              className={`card flex items-start gap-3 p-3 ${on ? "border-emerald-500" : ""}`}
            >
              <input
                type="checkbox"
                name="milestone"
                value={a.apiName}
                checked={on}
                onChange={() => toggle(a.apiName)}
                aria-label={hide ? "Conquista oculta" : a.name}
                className="mt-1 accent-emerald-600"
              />
              {a.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.icon} alt="" width={40} height={40} className={`rounded ${hide ? "blur-sm" : ""}`} />
              ) : (
                <span className="h-10 w-10 shrink-0 rounded bg-slate-800" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                {hide ? (
                  <button
                    type="button"
                    className="text-left text-sm text-slate-400 underline decoration-dotted"
                    onClick={() => setRevealed((prev) => new Set(prev).add(a.apiName))}
                  >
                    Conquista oculta · tocar para mostrar
                  </button>
                ) : (
                  <>
                    <p className="text-sm font-medium">{a.name}</p>
                    {a.description && <p className="text-xs text-slate-400">{a.description}</p>}
                  </>
                )}
                <p className="text-xs text-slate-500">
                  {a.globalPercent === null ? "Sem dados globais" : `${a.globalPercent.toFixed(1)}% dos jogadores`}
                </p>
                {on && (
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="radio"
                      checked={final === a.apiName}
                      onChange={() => setFinal(a.apiName)}
                      className="accent-emerald-600"
                    />
                    Este é o final da história
                  </label>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </form>
  );
}
