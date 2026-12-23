import "server-only";
import { prisma } from "./prisma";

export type PlaytimeResult = "ok" | "private" | "no_steam" | "error";

/**
 * Lê na Steam o tempo jogado de cada jogo da Steam na lista individual do
 * usuário (IPlayerService/GetOwnedGames, uma chamada só).
 */
export async function syncUserPlaytime(userId: string): Promise<{ result: PlaytimeResult; updated: number }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { steamId: true } });
  if (!user?.steamId) return { result: "no_steam", updated: 0 };
  const key = process.env.STEAM_API_KEY;
  if (!key) return { result: "error", updated: 0 };

  const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/");
  url.searchParams.set("key", key);
  url.searchParams.set("steamid", user.steamId);
  url.searchParams.set("include_played_free_games", "1");
  let games: { appid: number; playtime_forever: number }[] | undefined;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!res.ok) return { result: "error", updated: 0 };
    const data = (await res.json()) as { response?: { games?: { appid: number; playtime_forever: number }[] } };
    games = data.response?.games;
  } catch {
    return { result: "error", updated: 0 };
  }
  // Perfil ou detalhes de jogos privados: a Steam responde sem a lista.
  if (!games) return { result: "private", updated: 0 };

  const minutes = new Map(games.map((g) => [g.appid, g.playtime_forever]));
  const list = await prisma.userGame.findMany({
    where: { userId, game: { steamAppId: { not: null } } },
    select: { id: true, game: { select: { steamAppId: true } } },
  });
  const now = new Date();
  let updated = 0;
  for (const ug of list) {
    const m = minutes.get(ug.game.steamAppId!);
    if (m === undefined) continue;
    await prisma.userGame.update({ where: { id: ug.id }, data: { playtimeMinutes: m, playtimeSyncedAt: now } });
    updated++;
  }
  return { result: "ok", updated };
}

export function describePlaytime(r: { result: PlaytimeResult; updated: number }) {
  switch (r.result) {
    case "ok":
      return r.updated === 0
        ? "Nenhum jogo da lista foi encontrado na sua conta Steam."
        : `Horas atualizadas de ${r.updated} ${r.updated === 1 ? "jogo" : "jogos"}.`;
    case "private":
      return 'Seu perfil Steam está privado. Em Steam → Editar perfil → Privacidade, deixe "Detalhes do jogo" como Público.';
    case "no_steam":
      return "Vincule seu perfil Steam na página Perfil para ver as horas.";
    default:
      return "A Steam não respondeu. Tente de novo em instantes.";
  }
}
