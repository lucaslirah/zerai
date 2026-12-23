"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { describeSync, gameAchievements, syncGroupGameAchievements } from "@/lib/achievements";
import type { FormState } from "./groups";

const id = z.string().min(1).max(40);

async function loadSteamGroupGame(groupGameId: unknown) {
  const parsed = id.safeParse(groupGameId);
  if (!parsed.success) throw new Error("Jogo inválido");
  const gg = await prisma.groupGame.findUnique({ where: { id: parsed.data }, include: { game: true } });
  if (!gg) throw new Error("Jogo não encontrado");
  const { user } = await requireMember(gg.groupId);
  if (!gg.game.steamAppId) throw new Error("Só jogos da Steam têm conquistas");
  return { gg, user, appId: gg.game.steamAppId };
}

export async function syncAchievements(_: FormState, formData: FormData): Promise<FormState> {
  const { gg } = await loadSteamGroupGame(formData.get("groupGameId"));
  // Evita várias buscas seguidas na Steam pelo mesmo jogo.
  if (gg.achievementsSyncedAt && Date.now() - gg.achievementsSyncedAt.getTime() < 60_000) {
    return { ok: "Atualizado há menos de um minuto." };
  }
  const result = await syncGroupGameAchievements(gg.id);
  refresh();
  const message = describeSync(result);
  return result.synced.length ? { ok: message } : { error: message };
}

/**
 * Salva os marcos escolhidos. Nomes e ordem vêm da Steam, não do formulário:
 * a ordem é da conquista mais comum para a mais rara, com o final por último.
 */
export async function saveMilestones(_: FormState, formData: FormData): Promise<FormState> {
  const { gg, user, appId } = await loadSteamGroupGame(formData.get("groupGameId"));
  const selected = z.array(z.string().min(1).max(200)).max(100).safeParse(formData.getAll("milestone"));
  if (!selected.success) return { error: "Seleção inválida." };
  const finalApi = String(formData.get("final") ?? "");
  const chosen = new Set(selected.data);
  if (chosen.size > 0 && !chosen.has(finalApi)) return { error: "Escolha qual dos marcos é o final da história." };

  let achievements;
  try {
    achievements = await gameAchievements(appId);
  } catch {
    return { error: "A Steam não respondeu. Tente de novo em instantes." };
  }
  const picked = achievements.filter((a) => chosen.has(a.apiName));
  if (picked.length !== chosen.size) return { error: "Alguma conquista não existe mais na Steam. Recarregue a página." };
  const ordered = [...picked.filter((a) => a.apiName !== finalApi), ...picked.filter((a) => a.apiName === finalApi)];

  await prisma.$transaction(async (tx) => {
    await tx.milestone.deleteMany({ where: { groupGameId: gg.id } });
    await tx.milestone.createMany({
      data: ordered.map((a, i) => ({
        groupGameId: gg.id,
        apiName: a.apiName,
        name: a.name,
        description: a.description,
        order: i + 1,
        isFinal: a.apiName === finalApi,
        hidden: a.hidden,
      })),
    });
    await logActivity(tx, {
      groupId: gg.groupId,
      actorId: user.id,
      action: "milestones.updated",
      entityId: gg.id,
      label: gg.game.name,
      newValue: String(ordered.length),
    });
  });

  // Busca as conquistas logo após configurar, para o progresso já aparecer.
  if (ordered.length > 0) await syncGroupGameAchievements(gg.id).catch(() => null);
  redirect(`/g/${gg.groupId}/jogos/${gg.id}`);
}
