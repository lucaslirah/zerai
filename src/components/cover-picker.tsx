"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/groups";

type Candidate = { title: string; description: string; url: string };

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Campo e valor que identificam o jogo (groupGameId ou userGameId). */
  idField: string;
  idValue: string;
  gameName: string;
  hasCover: boolean;
};

/**
 * Troca a capa de um jogo fora da Steam: escolhendo uma das capas achadas na
 * Wikipédia ou colando o link de uma imagem.
 */
export function CoverPicker({ action, idField, idValue, gameName, hasCover }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(gameName);
  const [items, setItems] = useState<Candidate[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState("");
  const [previewOk, setPreviewOk] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) {
      setOpen(false);
      setCustomUrl("");
    }
    return result;
  }, undefined);

  async function search(q: string) {
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/covers/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro na busca");
      setItems(data.items);
    } catch (e) {
      setSearchError(e instanceof Error ? e.message : "Erro na busca");
    } finally {
      setSearching(false);
    }
  }

  if (!open) {
    return (
      <div className="space-y-1">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setOpen(true);
            if (items === null) search(query);
          }}
        >
          {hasCover ? "Trocar capa" : "Escolher capa"}
        </button>
        {state?.ok && <p className="text-sm text-emerald-400">{state.ok}</p>}
      </div>
    );
  }

  const isHttps = /^https:\/\/\S+$/i.test(customUrl.trim());

  return (
    <div className="space-y-3 rounded-lg border border-slate-700 p-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim().length >= 2) search(query.trim());
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={120}
          className="input min-w-0 flex-1"
          aria-label="Nome para buscar a capa"
        />
        <button type="submit" disabled={searching} className="btn-secondary whitespace-nowrap">
          Buscar
        </button>
      </form>

      {searching && <p className="text-sm text-slate-400">Buscando capas…</p>}
      {searchError && <p className="text-sm text-rose-400">{searchError}</p>}
      {!searching && items?.length === 0 && (
        <p className="text-sm text-slate-400">
          Nenhuma capa encontrada. Tente o nome em inglês ou cole o link de uma imagem abaixo.
        </p>
      )}

      {items && items.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {items.map((c) => (
            <li key={c.url}>
              <form action={formAction}>
                <input type="hidden" name={idField} value={idValue} />
                <input type="hidden" name="coverUrl" value={c.url} />
                <button
                  type="submit"
                  disabled={pending}
                  title={`${c.title} (${c.description})`}
                  className="block w-full space-y-1 rounded-lg p-1 text-left hover:bg-slate-800 disabled:opacity-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.url} alt="" className="aspect-[3/4] w-full rounded object-cover" />
                  <span className="line-clamp-2 text-xs">{c.title}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={formAction} className="space-y-2">
        <input type="hidden" name={idField} value={idValue} />
        <label className="block text-sm text-slate-400" htmlFor={`cover-url-${idValue}`}>
          Ou cole o link de uma imagem
        </label>
        <div className="flex gap-2">
          <input
            id={`cover-url-${idValue}`}
            name="coverUrl"
            value={customUrl}
            onChange={(e) => {
              setCustomUrl(e.target.value);
              setPreviewOk(false);
            }}
            placeholder="https://…"
            maxLength={1000}
            className="input min-w-0 flex-1"
          />
          <button type="submit" disabled={pending || !isHttps || !previewOk} className="btn-primary">
            Usar
          </button>
        </div>
        {isHttps && (
          // A prévia confirma que o link é uma imagem antes de salvar.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={customUrl.trim()}
            alt="Prévia da capa"
            referrerPolicy="no-referrer"
            onLoad={() => setPreviewOk(true)}
            onError={() => setPreviewOk(false)}
            className={`max-h-40 rounded ${previewOk ? "" : "hidden"}`}
          />
        )}
        {isHttps && !previewOk && (
          <p className="text-xs text-slate-500">Esperando a imagem carregar. Se não aparecer, o link não é de uma imagem.</p>
        )}
      </form>

      <div className="flex flex-wrap gap-2">
        {hasCover && (
          <form action={formAction}>
            <input type="hidden" name={idField} value={idValue} />
            <input type="hidden" name="coverUrl" value="" />
            <button type="submit" disabled={pending} className="btn-icon text-rose-400">
              Remover capa
            </button>
          </form>
        )}
        <button type="button" className="btn-icon" onClick={() => setOpen(false)}>
          Cancelar
        </button>
      </div>
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
    </div>
  );
}
