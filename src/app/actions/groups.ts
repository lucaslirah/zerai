"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";
import { logActivity, logPersonalActivity } from "@/lib/activity";
import { resolveSteamId } from "@/lib/steam";

export type FormState = { error?: string; ok?: string } | undefined;

function newInviteCode() {
  // 10 caracteres de base64url: difícil de adivinhar e fácil de compartilhar.
  return randomBytes(8).toString("base64url").slice(0, 10);
}

const groupNameSchema = z.string().trim().min(2).max(60);

export async function createGroup(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = groupNameSchema.safeParse(formData.get("name"));
  if (!name.success) return { error: "O nome precisa ter entre 2 e 60 caracteres." };

  const group = await prisma.$transaction(async (tx) => {
    const g = await tx.group.create({
      data: {
        name: name.data,
        inviteCode: newInviteCode(),
        createdById: user.id,
        members: { create: { userId: user.id } },
      },
    });
    await logActivity(tx, {
      groupId: g.id,
      actorId: user.id,
      action: "group.created",
      label: g.name,
    });
    return g;
  });

  redirect(`/g/${group.id}`);
}

export async function joinGroup(formData: FormData) {
  const user = await requireUser();
  const code = z.string().min(1).max(20).safeParse(formData.get("code"));
  if (!code.success) redirect("/grupos");

  const group = await prisma.group.findUnique({ where: { inviteCode: code.data } });
  if (!group) redirect("/grupos");

  await prisma.$transaction(async (tx) => {
    const existing = await tx.membership.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: user.id } },
    });
    if (existing) return;
    await tx.membership.create({ data: { groupId: group.id, userId: user.id } });
    await logActivity(tx, {
      groupId: group.id,
      actorId: user.id,
      action: "group.joined",
    });
  });

  redirect(`/g/${group.id}`);
}

export async function linkSteamProfile(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const input = z.string().trim().min(2).max(200).safeParse(formData.get("steam"));
  if (!input.success) return { error: "Cole o link do seu perfil Steam." };

  let steamId: string | null;
  try {
    steamId = await resolveSteamId(input.data);
  } catch {
    return { error: "Não consegui falar com a Steam agora. Tente de novo." };
  }
  if (!steamId) {
    return { error: "Perfil não encontrado. Confira o link e se o perfil é público." };
  }

  const taken = await prisma.user.findFirst({
    where: { steamId, NOT: { id: user.id } },
    select: { id: true },
  });
  if (taken) return { error: "Este perfil Steam já está vinculado a outra conta." };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { steamId } });
    await logPersonalActivity(tx, {
      actorId: user.id,
      action: "user.steam_linked",
      newValue: steamId,
    });
  });
  refresh();
  return { ok: "Perfil Steam vinculado." };
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
