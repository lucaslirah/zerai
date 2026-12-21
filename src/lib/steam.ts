import "server-only";

const STORE = "https://store.steampowered.com";

// Categorias da loja que indicam jogo para mais de uma pessoa.
// 1 Multijogador, 9 Co-op, 38 Co-op online, 39 Co-op local/tela dividida,
// 24 Tela dividida, 36 Multijogador online, 37 Multijogador local.
const MULTIPLAYER_CATEGORIES = new Set([1, 9, 24, 36, 37, 38, 39]);

export type StoreSearchItem = {
  appId: number;
  name: string;
  imageUrl: string | null;
};

export type AppDetails = {
  appId: number;
  name: string;
  coverUrl: string | null;
  multiplayer: boolean;
};

export async function searchStore(term: string): Promise<StoreSearchItem[]> {
  const url = new URL("/api/storesearch/", STORE);
  url.searchParams.set("term", term);
  url.searchParams.set("l", "portuguese");
  url.searchParams.set("cc", "BR");

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Busca na Steam falhou (${res.status})`);
  const data = (await res.json()) as {
    items?: { id: number; name: string; tiny_image?: string }[];
  };
  return (data.items ?? []).map((i) => ({
    appId: i.id,
    name: i.name,
    imageUrl: i.tiny_image ?? null,
  }));
}

export async function getAppDetails(appId: number): Promise<AppDetails | null> {
  const url = new URL("/api/appdetails", STORE);
  url.searchParams.set("appids", String(appId));
  url.searchParams.set("l", "portuguese");
  url.searchParams.set("cc", "BR");

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const data = (await res.json()) as Record<
    string,
    {
      success: boolean;
      data?: {
        name: string;
        header_image?: string;
        categories?: { id: number }[];
      };
    }
  >;
  const entry = data[String(appId)];
  if (!entry?.success || !entry.data) return null;
  return {
    appId,
    name: entry.data.name,
    coverUrl: entry.data.header_image ?? null,
    multiplayer: (entry.data.categories ?? []).some((c) =>
      MULTIPLAYER_CATEGORIES.has(c.id),
    ),
  };
}

const STEAM_ID64 = /^7656\d{13}$/;

/**
 * Converte o que o usuário colou (link do perfil, nome personalizado ou
 * SteamID64) em SteamID64. Retorna null se o perfil não for encontrado.
 */
export async function resolveSteamId(input: string): Promise<string | null> {
  const value = input.trim();
  if (STEAM_ID64.test(value)) return value;

  const profiles = value.match(/steamcommunity\.com\/profiles\/(\d+)/i);
  if (profiles && STEAM_ID64.test(profiles[1])) return profiles[1];

  const vanity =
    value.match(/steamcommunity\.com\/id\/([\w-]+)/i)?.[1] ??
    (/^[\w-]{2,32}$/.test(value) ? value : null);
  if (!vanity) return null;

  const key = process.env.STEAM_API_KEY;
  if (key) {
    const url = new URL(
      "https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/",
    );
    url.searchParams.set("key", key);
    url.searchParams.set("vanityurl", vanity);
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const data = (await res.json()) as {
        response?: { success: number; steamid?: string };
      };
      if (data.response?.success === 1 && data.response.steamid) {
        return data.response.steamid;
      }
      return null;
    }
  }

  // Sem chave de API: o perfil público em XML também traz o SteamID64.
  const res = await fetch(
    `https://steamcommunity.com/id/${encodeURIComponent(vanity)}/?xml=1`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) return null;
  const xml = await res.text();
  const id = xml.match(/<steamID64>(\d+)<\/steamID64>/)?.[1];
  return id && STEAM_ID64.test(id) ? id : null;
}

export function steamStoreUrl(appId: number) {
  return `${STORE}/app/${appId}`;
}

export function steamProfileUrl(steamId: string) {
  return `https://steamcommunity.com/profiles/${steamId}`;
}
