"use client";

import { useSyncExternalStore } from "react";
import {
  ACCENTS,
  ACCENT_KEY,
  THEMES,
  THEME_KEY,
  type AccentValue,
  type ThemeValue,
} from "@/lib/theme";

declare global {
  interface Window {
    __zeraiApplyTheme?: () => void;
  }
}

// Avisa os componentes montados quando a preferência muda.
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function read(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Navegação privada sem localStorage: vale só até recarregar.
  }
  window.__zeraiApplyTheme?.();
  listeners.forEach((cb) => cb());
}

export function ThemePicker() {
  const theme = useSyncExternalStore(subscribe, () => read(THEME_KEY, "dark"), () => "dark") as ThemeValue;
  const accent = useSyncExternalStore(
    subscribe,
    () => read(ACCENT_KEY, "emerald"),
    () => "emerald",
  ) as AccentValue;

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm text-slate-400">Fundo</legend>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={theme === t.value}
              onClick={() => save(THEME_KEY, t.value)}
              className={theme === t.value ? "btn-primary" : "btn-secondary"}
            >
              {t.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm text-slate-400">Cor de destaque</legend>
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              type="button"
              aria-pressed={accent === a.value}
              onClick={() => save(ACCENT_KEY, a.value)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${
                accent === a.value ? "border-slate-100" : "border-slate-700 hover:bg-slate-800"
              }`}
            >
              <span className="h-4 w-4 rounded-full" style={{ background: a.color }} />
              {a.label}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-slate-500">A escolha fica salva neste aparelho.</p>
    </div>
  );
}
