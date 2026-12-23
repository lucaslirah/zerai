import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncGroupGameAchievements } from "@/lib/achievements";

export const maxDuration = 60;

/**
 * Cron diário da Vercel (vercel.json): atualiza as conquistas dos jogos em
 * andamento que têm marcos. A Vercel manda o CRON_SECRET no cabeçalho.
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
  return NextResponse.json({ games: games.length, synced });
}
