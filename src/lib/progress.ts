import "server-only";
import { prisma } from "./prisma";

// Progresso dos jogos do grupo (documento da ideia, seção 7).
// - Com marcos: cada marco vale 1/N. Entre um marco e o próximo, avança pelas
//   horas jogadas desde o último marco, comparadas ao tempo médio entre marcos
//   (tempo para zerar ÷ N), sem passar do próximo marco (7.3 a, b).
// - Marco final alcançado: 100% (7.3 c).
// - Sem marcos: horas jogadas ÷ tempo para zerar, até 95% (7.3 d).
// - Só contam conquistas desbloqueadas durante as jogatinas do grupo, por quem
//   estava presente (7.4).

export const TIME_CAP = 95;

// Folga em torno da jogatina, porque o horário registrado costuma ser aproximado.
const BEFORE_MS = 60 * 60_000;
const AFTER_MS = 2 * 60 * 60_000;

export type MilestoneProgress = {
  id: string;
  name: string;
  description: string | null;
  order: number;
  isFinal: boolean;
  hidden: boolean;
  /** Quando foi alcançado numa jogatina, ou null. */
  reachedAt: Date | null;
  reachedBy: string | null;
  /** Alcançado ou já ultrapassado (um marco posterior foi alcançado). */
  passed: boolean;
};

export type Progress = {
  /** 0 a 100, ou null quando não dá para calcular. */
  percent: number | null;
  basis: "marcos" | "tempo" | "finalizado" | "manual" | null;
  playedMinutes: number;
  estimatedHours: number | null;
  milestones: MilestoneProgress[];
  finalReached: boolean;
};

/** Cálculo só por tempo (7.3 d). */
export function computeProgress(status: string, estimatedHours: number | null, playedMinutes: number): Progress {
  const base = { playedMinutes, estimatedHours, milestones: [], finalReached: false };
  if (status === "FINALIZADO") return { ...base, percent: 100, basis: "finalizado" };
  if (!estimatedHours) return { ...base, percent: null, basis: null };
  const raw = (playedMinutes / (estimatedHours * 60)) * 100;
  return { ...base, percent: Math.min(TIME_CAP, Math.floor(raw)), basis: "tempo" };
}

/**
 * Progresso completo de um jogo do grupo, com marcos quando houver. Uma
 * correção manual do grupo (7.5) substitui o cálculo, exceto em jogos finalizados.
 */
export async function groupGameProgress(groupGameId: string): Promise<Progress> {
  const [progress, gg] = await Promise.all([
    calculateGroupGameProgress(groupGameId),
    prisma.groupGame.findUniqueOrThrow({ where: { id: groupGameId }, select: { status: true, progressOverride: true } }),
  ]);
  if (gg.status === "FINALIZADO" || gg.progressOverride === null) return progress;
  return { ...progress, percent: gg.progressOverride, basis: "manual" };
}

async function calculateGroupGameProgress(groupGameId: string): Promise<Progress> {
  const gg = await prisma.groupGame.findUniqueOrThrow({
    where: { id: groupGameId },
    include: {
      game: { select: { steamAppId: true } },
      milestones: { orderBy: { order: "asc" } },
      sessions: {
        where: { status: "REALIZADA" },
        orderBy: { startsAt: "asc" },
        include: { attendances: { where: { attended: true }, select: { userId: true } } },
      },
    },
  });
  const playedMinutes = gg.sessions.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);
  const appId = gg.game.steamAppId;
  if (!appId || gg.milestones.length === 0) {
    return computeProgress(gg.status, gg.estimatedHours, playedMinutes);
  }

  const attendees = [...new Set(gg.sessions.flatMap((s) => s.attendances.map((a) => a.userId)))];
  const unlocks = attendees.length
    ? await prisma.achievementUnlock.findMany({
        where: { steamAppId: appId, userId: { in: attendees }, apiName: { in: gg.milestones.map((m) => m.apiName) } },
        include: { user: { select: { name: true } } },
      })
    : [];

  // Desbloqueio que aconteceu durante uma jogatina em que a pessoa estava.
  const duringSession = (userId: string, at: Date) =>
    gg.sessions.some((s) => {
      if (!s.attendances.some((a) => a.userId === userId)) return false;
      const start = s.startsAt.getTime() - BEFORE_MS;
      const end = s.startsAt.getTime() + (s.durationMinutes ?? 0) * 60_000 + AFTER_MS;
      return at.getTime() >= start && at.getTime() <= end;
    });

  const reached = new Map<string, { at: Date; by: string }>();
  for (const u of unlocks) {
    if (!duringSession(u.userId, u.unlockedAt)) continue;
    const prev = reached.get(u.apiName);
    if (!prev || u.unlockedAt < prev.at) reached.set(u.apiName, { at: u.unlockedAt, by: u.user.name });
  }

  const n = gg.milestones.length;
  const lastReached = [...gg.milestones].reverse().find((m) => reached.has(m.apiName)) ?? null;
  const k = lastReached?.order ?? 0;
  const milestones: MilestoneProgress[] = gg.milestones.map((m) => ({
    id: m.id,
    name: m.name,
    description: m.description,
    order: m.order,
    isFinal: m.isFinal,
    hidden: m.hidden,
    reachedAt: reached.get(m.apiName)?.at ?? null,
    reachedBy: reached.get(m.apiName)?.by ?? null,
    passed: m.order <= k,
  }));
  const finalReached = milestones.some((m) => m.isFinal && m.reachedAt);
  const base = { playedMinutes, estimatedHours: gg.estimatedHours, milestones, finalReached };

  if (gg.status === "FINALIZADO" || finalReached) return { ...base, percent: 100, basis: "marcos" };

  let fraction = 0;
  if (gg.estimatedHours) {
    const since = lastReached ? reached.get(lastReached.apiName)!.at.getTime() : -Infinity;
    // Minutos jogados depois do último marco, incluindo o resto da jogatina
    // em que ele foi alcançado.
    const minutesSince = gg.sessions.reduce((sum, s) => {
      const start = s.startsAt.getTime();
      const end = start + (s.durationMinutes ?? 0) * 60_000;
      return sum + Math.max(0, end - Math.max(start, since)) / 60_000;
    }, 0);
    const perMilestone = (gg.estimatedHours * 60) / n;
    fraction = Math.min(1, minutesSince / perMilestone);
  }
  // Sem o marco final, nunca chega a 100%.
  const percent = Math.min(99, Math.floor(((k + fraction) / n) * 100));
  return { ...base, percent, basis: "marcos" };
}

/**
 * Progresso de um jogo da lista individual: tempo jogado na Steam dividido
 * pelo tempo para zerar, até 95%. Sem horas da Steam, não calcula.
 */
export function userGameProgress(ug: { status: string; estimatedHours: number | null; playtimeMinutes: number | null }) {
  if (ug.status !== "FINALIZADO" && ug.playtimeMinutes === null) {
    return computeProgress(ug.status, null, 0);
  }
  return computeProgress(ug.status, ug.estimatedHours, ug.playtimeMinutes ?? 0);
}

export function howLongToBeatUrl(name: string) {
  return `https://howlongtobeat.com/?q=${encodeURIComponent(name)}`;
}
