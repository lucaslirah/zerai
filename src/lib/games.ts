import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getAppDetails } from "./steam";
import { findCover } from "./covers";

type Tx = Prisma.TransactionClient;

/** Dados do formulário "adicionar jogo": um app da Steam ou um nome manual. */
export const gameInputSchema = z.union([
  z.object({ steamAppId: z.coerce.number().int().positive() }),
  z.object({ name: z.string().trim().min(1).max(120) }),
]);

export type GameInput = z.infer<typeof gameInputSchema>;

export function parseGameInput(formData: FormData): GameInput | null {
  const appId = formData.get("steamAppId");
  const name = formData.get("name");
  const parsed = gameInputSchema.safeParse(
    appId ? { steamAppId: appId } : { name: name ?? "" },
  );
  return parsed.success ? parsed.data : null;
}

/**
 * Busca os detalhes na Steam antes de abrir a transação, para não segurar
 * uma conexão do banco esperando a rede.
 */
export async function resolveGameInput(input: GameInput) {
  if ("steamAppId" in input) {
    const details = await getAppDetails(input.steamAppId);
    if (!details) return null;
    return {
      steamAppId: details.appId,
      name: details.name,
      coverUrl: details.coverUrl,
      multiplayer: details.multiplayer,
    };
  }
  return {
    steamAppId: null,
    name: input.name,
    // Fora da Steam, tenta achar a capa na Wikipédia.
    coverUrl: await findCover(input.name),
    multiplayer: false,
  };
}

export type ResolvedGame = NonNullable<Awaited<ReturnType<typeof resolveGameInput>>>;

/** Reaproveita o jogo do catálogo quando já existe para o mesmo app da Steam. */
export async function upsertGame(tx: Tx, g: ResolvedGame) {
  if (g.steamAppId) {
    return tx.game.upsert({
      where: { steamAppId: g.steamAppId },
      create: g,
      update: { name: g.name, coverUrl: g.coverUrl, multiplayer: g.multiplayer },
    });
  }
  return tx.game.create({ data: g });
}
