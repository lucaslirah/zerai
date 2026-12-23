import "server-only";
import { prisma } from "./prisma";

// Conquistas da Steam (documento da ideia, seção 7). A chave da Web API fica
// só no servidor, em STEAM_API_KEY.

const API = "https://api.steampowered.com/ISteamUserStats";

function apiKey() {
  const key = process.env.STEAM_API_KEY;
  if (!key) throw new Error("STEAM_API_KEY não está definida");
  return key;
}

async function getJson<T>(url: URL): Promise<{ status: number; data: T | null }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  const data = (await res.json().catch(() => null)) as T | null;
  return { status: res.status, data };
}

export type GameAchievement = {
  apiName: string;
  name: string;
  description: string | null;
  hidden: boolean;
  icon: string | null;
  /** Porcentagem de jogadores que desbloquearam, ou null se a Steam não informar. */
  globalPercent: number | null;
  /** Nome e descrição em inglês, usados para sugerir os marcos. */
  englishText: string;
};

type SchemaResponse = {
  game?: {
    availableGameStats?: {
      achievements?: {
        name: string;
        displayName: string;
        description?: string;
        hidden: number;
        icon?: string;
      }[];
    };
  };
};

async function schema(appId: number, language: string) {
  const url = new URL(`${API}/GetSchemaForGame/v2/`);
  url.searchParams.set("key", apiKey());
  url.searchParams.set("appid", String(appId));
  url.searchParams.set("l", language);
  const { data } = await getJson<SchemaResponse>(url);
  return data?.game?.availableGameStats?.achievements ?? [];
}

/** Conquistas do jogo, da mais comum para a mais rara. */
export async function gameAchievements(appId: number): Promise<GameAchievement[]> {
  const globalUrl = new URL(`${API}/GetGlobalAchievementPercentagesForApp/v2/`);
  globalUrl.searchParams.set("gameid", String(appId));
  const [pt, en, global] = await Promise.all([
    schema(appId, "brazilian"),
    schema(appId, "english"),
    getJson<{ achievementpercentages?: { achievements?: { name: string; percent: number | string }[] } }>(globalUrl),
  ]);
  const english = new Map(en.map((a) => [a.name, `${a.displayName} ${a.description ?? ""}`]));
  const percent = new Map(
    (global.data?.achievementpercentages?.achievements ?? []).map((a) => [a.name, Number(a.percent)]),
  );
  return pt
    .map((a) => ({
      apiName: a.name,
      name: a.displayName,
      description: a.description?.trim() || null,
      hidden: a.hidden === 1,
      icon: a.icon ?? null,
      globalPercent: percent.has(a.name) ? percent.get(a.name)! : null,
      englishText: english.get(a.name) ?? "",
    }))
    .sort((a, b) => (b.globalPercent ?? -1) - (a.globalPercent ?? -1));
}

// Termos que indicam avanço na história (seção 7.2). "Complete" sozinho pega
// conquistas de missão e desafio, então só conta junto de "game", "story" etc.
const STORY =
  /\b(chapter|act (\d+|[ivx]+)\b|prologue|epilogue|ending|story|campaign|cap[ií]tulo|pr[oó]logo|ep[ií]logo|hist[oó]ria|campanha|((complete|finish|beat|conclua|termine|zere) (the |o |a )?(game|story|campaign|main|jogo|hist[oó]ria|campanha)))\b/i;
const FINAL = /\b(ending|epilogue|ep[ií]logo|(complete|finish|beat|conclua|termine|zere) (the |o )?(game|story|jogo|hist[oó]ria))\b/i;
// Termos de desafio, que aparecem em conquistas de dificuldade e não de história.
const CHALLENGE = /\b(mode|difficulty|hard|insane|nightmare|without|no damage|speedrun|under \d+|in one|completion|single playthrough|refuse|modo|dificuldade|sem )\b|\d+\s*%/i;

/**
 * Sugere os marcos: conquistas que parecem de história, da mais comum para a
 * mais rara. O marco final é a que fala em terminar o jogo ou, se não houver,
 * a sugerida mais rara. Muitos jogos escondem as conquistas de história, então
 * a sugestão pode vir vazia; o grupo escolhe na lista completa.
 */
export function suggestMilestones(achievements: GameAchievement[]) {
  const story = achievements.filter((a) => STORY.test(a.englishText) && !CHALLENGE.test(a.englishText));
  const final = story.filter((a) => FINAL.test(a.englishText)).at(-1) ?? story.at(-1);
  return { apiNames: story.map((a) => a.apiName), finalApiName: final?.apiName ?? null };
}
export type SyncResult = {
  synced: string[];
  privateProfiles: string[];
  withoutSteam: string[];
  /** A Steam diz que o jogo não está na conta. */
  notOwned: string[];
  failed: string[];
};

/**
 * Busca na Steam as conquistas dos participantes do jogo e guarda as
 * desbloqueadas. Não lança erro por causa de um perfil: devolve o que houve.
 */
export async function syncGroupGameAchievements(groupGameId: string): Promise<SyncResult> {
  const gg = await prisma.groupGame.findUniqueOrThrow({
    where: { id: groupGameId },
    include: {
      game: true,
      participants: { include: { user: { select: { id: true, name: true, steamId: true } } } },
    },
  });
  const result: SyncResult = { synced: [], privateProfiles: [], withoutSteam: [], notOwned: [], failed: [] };
  const appId = gg.game.steamAppId;
  if (!appId) return result;

  for (const { user } of gg.participants) {
    if (!user.steamId) {
      result.withoutSteam.push(user.name);
      continue;
    }
    const url = new URL(`${API}/GetPlayerAchievements/v1/`);
    url.searchParams.set("key", apiKey());
    url.searchParams.set("steamid", user.steamId);
    url.searchParams.set("appid", String(appId));
    try {
      const { status, data } = await getJson<{
        playerstats?: {
          success?: boolean;
          error?: string;
          achievements?: { apiname: string; achieved: number; unlocktime: number }[];
        };
      }>(url);
      const stats = data?.playerstats;
      if (!stats?.success) {
        // 403 "Profile is not public"; outros erros vêm como 400/500.
        if (status === 403 || /not public/i.test(stats?.error ?? "")) result.privateProfiles.push(user.name);
        else if (/no stats|not own/i.test(stats?.error ?? "")) result.notOwned.push(user.name);
        else result.failed.push(user.name);
        continue;
      }
      const unlocked = (stats.achievements ?? []).filter((a) => a.achieved === 1 && a.unlocktime > 0);
      await prisma.achievementUnlock.createMany({
        data: unlocked.map((a) => ({
          userId: user.id,
          steamAppId: appId,
          apiName: a.apiname,
          unlockedAt: new Date(a.unlocktime * 1000),
        })),
        skipDuplicates: true,
      });
      result.synced.push(user.name);
    } catch {
      result.failed.push(user.name);
    }
  }
  await prisma.groupGame.update({ where: { id: gg.id }, data: { achievementsSyncedAt: new Date() } });
  return result;
}

export function describeSync(r: SyncResult) {
  const parts: string[] = [];
  if (r.synced.length) parts.push(`Conquistas atualizadas de ${r.synced.join(", ")}.`);
  if (r.privateProfiles.length) {
    parts.push(`Perfil ou detalhes de jogos privados: ${r.privateProfiles.join(", ")}.`);
  }
  if (r.withoutSteam.length) parts.push(`Sem Steam vinculada: ${r.withoutSteam.join(", ")}.`);
  if (r.notOwned.length) parts.push(`Jogo não encontrado na conta Steam de ${r.notOwned.join(", ")}.`);
  if (r.failed.length) parts.push(`A Steam não respondeu para ${r.failed.join(", ")}.`);
  return parts.join(" ") || "Nenhum participante para atualizar.";
}
