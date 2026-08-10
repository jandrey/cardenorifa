"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings, raffles } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

const pixDetailsSchema = z.object({
  pix: z.string().trim().max(180),
  pixName: z.string().trim().max(120).default(""),
  pixBank: z.string().trim().max(120).default(""),
});

export type PixDetails = z.infer<typeof pixDetailsSchema>;

export async function ensureAppSettings() {
  await requireAdmin();
  const db = getDb();
  const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(appSettings)
    .values({ id: 1, defaultPix: "", defaultPixName: "", defaultPixBank: "" })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [fallback] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  return (
    fallback ?? {
      id: 1,
      defaultPix: "",
      defaultPixName: "",
      defaultPixBank: "",
      updatedAt: new Date(),
    }
  );
}

export async function saveDefaultPix(input: PixDetails & { applyToAllRaffles?: boolean }) {
  await requireAdmin();
  const data = pixDetailsSchema.parse(input);
  const db = getDb();
  await ensureAppSettings();

  const [updated] = await db
    .update(appSettings)
    .set({
      defaultPix: data.pix,
      defaultPixName: data.pixName,
      defaultPixBank: data.pixBank,
      updatedAt: new Date(),
    })
    .where(eq(appSettings.id, 1))
    .returning();

  let appliedCount = 0;
  if (input.applyToAllRaffles) {
    const result = await db
      .update(raffles)
      .set({
        pix: data.pix,
        pixName: data.pixName,
        pixBank: data.pixBank,
        updatedAt: new Date(),
      })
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
  if (!settings.defaultPix) throw new Error("Salve uma chave Pix padrão antes de aplicar nas rifas.");

  const result = await getDb()
    .update(raffles)
    .set({
      pix: settings.defaultPix,
      pixName: settings.defaultPixName,
      pixBank: settings.defaultPixBank,
      updatedAt: new Date(),
    })
    .returning({ id: raffles.id });

  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/templates");
  return {
    appliedCount: result.length,
    pix: settings.defaultPix,
    pixName: settings.defaultPixName,
    pixBank: settings.defaultPixBank,
  };
}
