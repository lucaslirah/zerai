import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncGroupGameAchievements } from "@/lib/achievements";
import { syncUserPlaytime } from "@/lib/playtime";

export const maxDuration = 60;

/**
 * Cron diário da Vercel (vercel.json): atualiza as conquistas dos jogos do
 * grupo em andamento que têm marcos e as horas da Steam das listas
 * individuais. A Vercel manda o CRON_SECRET no cabeçalho.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  if (!process.env.STEAM_API_KEY) return NextResponse.json({ error: "Sem STEAM_API_KEY" }, { status: 500 });

  const games = await prisma.groupGame.findMany({
    where: { status: "JOGANDO", game: { steamAppId: { not: null } }, milestones: { some: {} } },
    select: { id: true },
  });
  let synced = 0;
  for (const g of games) {
    const r = await syncGroupGameAchievements(g.id).catch(() => null);
    if (r?.synced.length) synced++;
  }
  // Horas da Steam de quem tem jogos da Steam em andamento na lista individual.
  const users = await prisma.user.findMany({
    where: {
      steamId: { not: null },
      userGames: { some: { status: { in: ["QUERO_JOGAR", "JOGANDO", "PAUSADO"] }, game: { steamAppId: { not: null } } } },
    },
    select: { id: true },
  });
  let playtime = 0;
  for (const u of users) {
    const r = await syncUserPlaytime(u.id).catch(() => null);
    if (r?.result === "ok") playtime++;
  }
  return NextResponse.json({ games: games.length, synced, users: users.length, playtime });
}
