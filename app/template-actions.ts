"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { messageTemplates, raffles } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_MESSAGE_TEMPLATES } from "@/lib/message-templates";

const uuid = z.string().uuid();

const templateBody = z.object({
  name: z.string().trim().min(2).max(120),
  complete: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  available: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  charge: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  result: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  isDefault: z.boolean().default(false),
});

export async function listMessageTemplates() {
  await requireAdmin();
  return getDb().select().from(messageTemplates).orderBy(asc(messageTemplates.name));
}

export async function ensureDefaultMessageTemplate() {
  await requireAdmin();
  const db = getDb();
  const existing = await db.select().from(messageTemplates).orderBy(asc(messageTemplates.createdAt));
  if (existing.length) {
    if (!existing.some((item) => item.isDefault)) {
      await db
        .update(messageTemplates)
        .set({ isDefault: true, updatedAt: new Date() })
        .where(eq(messageTemplates.id, existing[0].id));
      return listMessageTemplates();
    }
    return existing;
  }

  await db.insert(messageTemplates).values({
    name: "Padrão do sistema",
    complete: DEFAULT_MESSAGE_TEMPLATES.complete,
    available: DEFAULT_MESSAGE_TEMPLATES.available,
    charge: DEFAULT_MESSAGE_TEMPLATES.charge,
    result: DEFAULT_MESSAGE_TEMPLATES.result,
    isDefault: true,
  });
  return listMessageTemplates();
}

export async function createMessageTemplate(input: z.infer<typeof templateBody>) {
  await requireAdmin();
  const data = templateBody.parse(input);
  const db = getDb();
  if (data.isDefault) {
    await db.update(messageTemplates).set({ isDefault: false, updatedAt: new Date() });
  }
  const [created] = await db
    .insert(messageTemplates)
    .values({
      name: data.name,
      complete: data.complete,
      available: data.available,
      charge: data.charge,
      result: data.result,
      isDefault: data.isDefault,
    })
    .returning();
  revalidatePath("/templates");
  revalidatePath("/");
  revalidatePath("/rifas");
  return created;
}

export async function updateMessageTemplate(input: z.infer<typeof templateBody> & { id: string }) {
  await requireAdmin();
  const data = templateBody.extend({ id: uuid }).parse(input);
  const db = getDb();
  if (data.isDefault) {
    await db.update(messageTemplates).set({ isDefault: false, updatedAt: new Date() });
  }
  const [updated] = await db
    .update(messageTemplates)
    .set({
      name: data.name,
      complete: data.complete,
      available: data.available,
      charge: data.charge,
      result: data.result,
      isDefault: data.isDefault,
      updatedAt: new Date(),
    })
    .where(eq(messageTemplates.id, data.id))
    .returning();
  if (!updated) throw new Error("Template não encontrado.");
  revalidatePath("/templates");
  revalidatePath("/");
  revalidatePath("/rifas");
  return updated;
}

export async function deleteMessageTemplate(id: string) {
  await requireAdmin();
  const templateId = uuid.parse(id);
  const db = getDb();
  const [current] = await db.select().from(messageTemplates).where(eq(messageTemplates.id, templateId)).limit(1);
  if (!current) throw new Error("Template não encontrado.");
  await db.delete(messageTemplates).where(eq(messageTemplates.id, templateId));
  if (current.isDefault) {
    const [next] = await db.select().from(messageTemplates).orderBy(asc(messageTemplates.createdAt)).limit(1);
    if (next) {
      await db
        .update(messageTemplates)
        .set({ isDefault: true, updatedAt: new Date() })
        .where(eq(messageTemplates.id, next.id));
    }
  }
  revalidatePath("/templates");
  revalidatePath("/");
  revalidatePath("/rifas");
}

export async function setDefaultMessageTemplate(id: string) {
  await requireAdmin();
  const templateId = uuid.parse(id);
  const db = getDb();
  await db.update(messageTemplates).set({ isDefault: false, updatedAt: new Date() });
  const [updated] = await db
    .update(messageTemplates)
    .set({ isDefault: true, updatedAt: new Date() })
    .where(eq(messageTemplates.id, templateId))
    .returning();
  if (!updated) throw new Error("Template não encontrado.");
  revalidatePath("/templates");
  revalidatePath("/");
  revalidatePath("/rifas");
  return updated;
}

export async function applyMessageTemplateToRaffle(input: { raffleId: string; templateId: string }) {
  await requireAdmin();
  const raffleId = uuid.parse(input.raffleId);
  const templateId = uuid.parse(input.templateId);
  const db = getDb();
  const [template] = await db.select().from(messageTemplates).where(eq(messageTemplates.id, templateId)).limit(1);
  if (!template) throw new Error("Template não encontrado.");

  const [updated] = await db
    .update(raffles)
    .set({
      messageTemplateId: template.id,
      messageTemplateComplete: template.complete,
      messageTemplateAvailable: template.available,
      messageTemplateCharge: template.charge,
      messageTemplateResult: template.result,
      updatedAt: new Date(),
    })
    .where(eq(raffles.id, raffleId))
    .returning();
  if (!updated) throw new Error("Rifa não encontrada.");
  revalidatePath("/");
  return updated;
}
