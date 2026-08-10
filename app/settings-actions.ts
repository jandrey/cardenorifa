"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings, raffles } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

const pixSchema = z.string().trim().max(180);

export async function ensureAppSettings() {
  await requireAdmin();
  const db = getDb();
  const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(appSettings)
    .values({ id: 1, defaultPix: "" })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [fallback] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  return fallback ?? { id: 1, defaultPix: "", updatedAt: new Date() };
}

export async function saveDefaultPix(input: { pix: string; applyToAllRaffles?: boolean }) {
  await requireAdmin();
  const pix = pixSchema.parse(input.pix ?? "");
  const db = getDb();
  await ensureAppSettings();

  const [updated] = await db
    .update(appSettings)
    .set({ defaultPix: pix, updatedAt: new Date() })
    .where(eq(appSettings.id, 1))
    .returning();

  let appliedCount = 0;
  if (input.applyToAllRaffles) {
    const result = await db
      .update(raffles)
      .set({ pix, updatedAt: new Date() })
      .returning({ id: raffles.id });
    appliedCount = result.length;
  }

  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/templates");
  return { settings: updated, appliedCount };
}

export async function applyDefaultPixToAllRaffles() {
  await requireAdmin();
  const settings = await ensureAppSettings();
  const pix = settings.defaultPix;
  if (!pix) throw new Error("Salve uma chave Pix padrão antes de aplicar nas rifas.");

  const result = await getDb()
    .update(raffles)
    .set({ pix, updatedAt: new Date() })
    .returning({ id: raffles.id });

  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/templates");
  return { appliedCount: result.length, pix };
}
