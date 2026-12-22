"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/app/actions/groups";

type Item = { appId: number; name: string; imageUrl: string | null };

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  hidden?: Record<string, string>;
  placeholder?: string;
};

/**
 * Busca jogos na loja Steam. Escolher um resultado envia o appId;
 * "Adicionar sem Steam" envia só o nome digitado.
 */
export function GameSearchForm({ action, hidden = {}, placeholder }: Props) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const appIdRef = useRef<HTMLInputElement>(null);

  const [state, formAction, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await action(prev, formData);
      // Limpa a busca depois de adicionar com sucesso.
      if (result?.ok) {
        setQuery("");
        setItems([]);
      }
      return result;
    },
    undefined,
  );

  const hasQuery = query.trim().length >= 2;
  const visibleItems = hasQuery ? items : [];

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/steam/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Erro na busca");
        setItems(data.items);
      } catch (e) {
        if (!controller.signal.aborted) {
          setSearchError(e instanceof Error ? e.message : "Erro na busca");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  function submitWith(appId: number | null) {
    if (!appIdRef.current || !formRef.current) return;
    appIdRef.current.value = appId ? String(appId) : "";
    formRef.current.requestSubmit();
  }

  return (
    <form ref={formRef} action={formAction} className="space-y-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input ref={appIdRef} type="hidden" name="steamAppId" />
      <div className="flex gap-2">
        <input
          name="name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // Enter não envia: o usuário escolhe um resultado ou "Adicionar sem Steam".
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder={placeholder ?? "Buscar jogo na Steam…"}
          maxLength={120}
          autoComplete="off"
          className="input min-w-0 flex-1"
        />
        <button
          type="button"
          disabled={pending || query.trim().length < 1}
          onClick={() => submitWith(null)}
          className="btn-secondary whitespace-nowrap"
          title="Adiciona com o nome digitado, sem vincular à Steam"
        >
          Adicionar sem Steam
        </button>
      </div>

      {hasQuery && searching && <p className="text-sm text-slate-400">Buscando…</p>}
      {searchError && <p className="text-sm text-rose-400">{searchError}</p>}
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}

      {visibleItems.length > 0 && (
        <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800">
          {visibleItems.map((item) => (
            <li key={item.appId}>
              <button
                type="button"
                disabled={pending}
                onClick={() => submitWith(item.appId)}
                className="flex w-full items-center gap-3 p-2 text-left hover:bg-slate-800 disabled:opacity-50"
              >
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" className="h-9 w-24 rounded object-cover" />
                ) : (
                  <span className="h-9 w-24 rounded bg-slate-800" />
                )}
                <span className="flex-1">{item.name}</span>
                <span className="text-sm text-emerald-400">{pending ? "…" : "+ Adicionar"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
