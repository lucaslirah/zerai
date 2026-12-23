import "server-only";
import { prisma } from "./prisma";

// Progresso dos jogos do grupo (documento da ideia, seção 7).
// Por enquanto só o cálculo por tempo (7.3 d): horas das jogatinas do grupo
// divididas pelo tempo estimado para zerar, limitado a 95% até o grupo marcar
// o jogo como Finalizado. O cálculo por marcos (conquistas da Steam) vem depois.

export const TIME_CAP = 95;

export type Progress = {
  /** 0 a 100, ou null quando não há tempo estimado. */
  percent: number | null;
  playedMinutes: number;
  estimatedHours: number | null;
};

export function computeProgress(status: string, estimatedHours: number | null, playedMinutes: number): Progress {
  if (status === "FINALIZADO") return { percent: 100, playedMinutes, estimatedHours };
  if (!estimatedHours) return { percent: null, playedMinutes, estimatedHours };
  const raw = (playedMinutes / (estimatedHours * 60)) * 100;
  return { percent: Math.min(TIME_CAP, Math.floor(raw)), playedMinutes, estimatedHours };
}

/** Minutos jogados em grupo (jogatinas registradas), por jogo do grupo. */
export async function playedMinutesByGroupGame(groupGameIds: string[]) {
  if (groupGameIds.length === 0) return new Map<string, number>();
  const rows = await prisma.gameSession.groupBy({
    by: ["groupGameId"],
    where: { groupGameId: { in: groupGameIds }, status: "REALIZADA" },
    _sum: { durationMinutes: true },
  });
  return new Map(rows.map((r) => [r.groupGameId, r._sum.durationMinutes ?? 0]));
}

export function howLongToBeatUrl(name: string) {
  return `https://howlongtobeat.com/?q=${encodeURIComponent(name)}`;
}
