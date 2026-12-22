// Preferência de aparência, guardada no navegador (localStorage) de cada aparelho.

export const THEMES = [
  { value: "dark", label: "Escuro" },
  { value: "light", label: "Claro" },
  { value: "system", label: "Automático" },
] as const;

export const ACCENTS = [
  { value: "emerald", label: "Verde", color: "oklch(59.6% 0.145 163.225)" },
  { value: "blue", label: "Azul", color: "oklch(54.6% 0.245 262.881)" },
  { value: "violet", label: "Roxo", color: "oklch(54.1% 0.281 293.009)" },
  { value: "pink", label: "Rosa", color: "oklch(59.2% 0.249 0.584)" },
  { value: "orange", label: "Laranja", color: "oklch(64.6% 0.222 41.116)" },
] as const;

export type ThemeValue = (typeof THEMES)[number]["value"];
export type AccentValue = (typeof ACCENTS)[number]["value"];

export const THEME_KEY = "zerai-theme";
export const ACCENT_KEY = "zerai-accent";

/**
 * Roda no <head> antes da primeira pintura, para a página já abrir com o tema
 * escolhido (sem piscar o tema escuro). No modo automático, acompanha o
 * sistema também depois de carregada.
 */
export const themeScript = `(function () {
  try {
    var d = document.documentElement;
    var mq = window.matchMedia("(prefers-color-scheme: light)");
    function apply() {
      var t = localStorage.getItem(${JSON.stringify(THEME_KEY)}) || "dark";
      var a = localStorage.getItem(${JSON.stringify(ACCENT_KEY)}) || "emerald";
      d.dataset.theme = t === "system" ? (mq.matches ? "light" : "dark") : t === "light" ? "light" : "dark";
      d.dataset.accent = a;
    }
    apply();
    window.__zeraiApplyTheme = apply;
    mq.addEventListener("change", apply);
  } catch (e) {}
})();`;
