import "server-only";
import { z } from "zod";

// Capas para jogos fora da Steam, tiradas da Wikipédia em inglês (sem chave de
// API). A imagem principal do artigo de um jogo costuma ser a capa da caixa.

const API = "https://en.wikipedia.org/w/api.php";
// A Wikimedia pede um User-Agent que identifique o app.
const USER_AGENT = "Zerai/0.1 (https://zerai-beta.vercel.app)";

export type CoverCandidate = { title: string; description: string; url: string };

// Palavras que não ajudam a distinguir um jogo de outro.
const IGNORED = new Set(["the", "a", "of", "video", "game", "o", "de", "do", "da"]);

function tokens(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t && !IGNORED.has(t));
}

/**
 * Nota de 0 a 1 para o quanto o título do artigo bate com o nome buscado.
 * Penaliza palavras a mais, para preferir "Super Mario 64" a "Super Mario 64 DS".
 */
function score(query: string, title: string) {
  const q = tokens(query);
  const t = tokens(title);
  if (q.length === 0) return 0;
  const tSet = new Set(t);
  const hits = q.filter((w) => tSet.has(w)).length;
  const extra = t.filter((w) => !q.includes(w)).length;
  return hits / q.length - extra * 0.05;
}

export async function searchCovers(name: string): Promise<CoverCandidate[]> {
  const url = new URL(API);
  const params = {
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: `${name} video game`,
    gsrlimit: "10",
    prop: "pageimages|description",
    piprop: "thumbnail",
    pithumbsize: "600",
    // Capas de jogos são imagens não livres; sem isso a API não as devolve.
    pilicense: "any",
    redirects: "1",
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Busca de capas falhou (${res.status})`);
  const data = (await res.json()) as {
    query?: {
      pages?: {
        title: string;
        index: number;
        description?: string;
        thumbnail?: { source: string };
      }[];
    };
  };

  return (data.query?.pages ?? [])
    .filter((p) => p.thumbnail && /video game/i.test(p.description ?? ""))
    .map((p) => ({ p, s: score(name, p.title) }))
    .sort((a, b) => b.s - a.s || a.p.index - b.p.index)
    .slice(0, 6)
    .map(({ p }) => ({
      title: p.title,
      description: p.description ?? "",
      url: p.thumbnail!.source,
    }));
}

/** Melhor capa para o nome, só quando o título bate bem. Nunca lança erro. */
export async function findCover(name: string): Promise<string | null> {
  try {
    const [best] = await searchCovers(name);
    return best && score(name, best.title) >= 0.75 ? best.url : null;
  } catch {
    return null;
  }
}

/** Link de capa enviado pelo usuário: https e tamanho limitado. Vazio remove a capa. */
export const coverUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => v === "" || /^https:\/\/[^\s"'<>]+$/i.test(v), "Use um link https da imagem.")
  .transform((v) => (v === "" ? null : v));
