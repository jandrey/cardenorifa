"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings, customers, messageTemplates, raffles, tickets } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_MESSAGE_TEMPLATES } from "@/lib/message-templates";

const uuid = z.string().uuid();
const status = z.enum(["reserved", "paid"]);

const raffleInput = z.object({
  id: uuid,
  title: z.string().trim().min(1).max(120),
  prize: z.string().max(2000).transform((value) => value.replace(/\r\n/g, "\n").trimEnd()),
  price: z.coerce.number().min(0).max(999999),
  size: z.union([z.literal(25), z.literal(100)]),
  drawDate: z.string().trim().max(80),
  extraction: z.string().trim().max(160),
  pix: z.string().trim().max(180),
  pixName: z.string().trim().max(120).default(""),
  pixBank: z.string().trim().max(120).default(""),
  note: z.string().max(2000).transform((value) => value.replace(/\r\n/g, "\n").trimEnd()),
  showAnimal: z.boolean(),
});

export type RaffleInput = z.infer<typeof raffleInput>;

const createRaffleInput = z.object({
  title: z.string().trim().min(1).max(120),
  prize: z.string().max(2000).transform((value) => value.replace(/\r\n/g, "\n").trimEnd()).default(""),
  price: z.coerce.number().min(0).max(999999),
  size: z.union([z.literal(25), z.literal(100)]),
  drawDate: z.string().trim().max(80).default(""),
  extraction: z.string().trim().max(160).default("1º prêmio da Loteria Federal"),
  pix: z.string().trim().max(180).default(""),
  pixName: z.string().trim().max(120).default(""),
  pixBank: z.string().trim().max(120).default(""),
  note: z.string().max(2000).transform((value) => value.replace(/\r\n/g, "\n").trimEnd()).default(""),
  showAnimal: z.boolean().default(true),
  messageTemplateId: uuid.nullable().optional(),
});

export type CreateRaffleInput = z.infer<typeof createRaffleInput>;

async function resolveTemplateForCreate(templateId?: string | null) {
  const db = getDb();
  if (templateId) {
    const [selected] = await db.select().from(messageTemplates).where(eq(messageTemplates.id, templateId)).limit(1);
    if (selected) return selected;
  }
  const [fallback] = await db.select().from(messageTemplates).where(eq(messageTemplates.isDefault, true)).limit(1);
  if (fallback) return fallback;
  return {
    id: null as string | null,
    complete: DEFAULT_MESSAGE_TEMPLATES.complete,
    available: DEFAULT_MESSAGE_TEMPLATES.available,
    charge: DEFAULT_MESSAGE_TEMPLATES.charge,
    result: DEFAULT_MESSAGE_TEMPLATES.result,
  };
}

async function resolvePixDetails(input: { pix: string; pixName: string; pixBank: string }) {
  if (input.pix.trim()) {
    return {
      pix: input.pix.trim(),
      pixName: input.pixName.trim(),
      pixBank: input.pixBank.trim(),
    };
  }
  const [settings] = await getDb().select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  return {
    pix: settings?.defaultPix?.trim() ?? "",
    pixName: settings?.defaultPixName?.trim() ?? "",
    pixBank: settings?.defaultPixBank?.trim() ?? "",
  };
}

export async function createRaffle(input: CreateRaffleInput) {
  await requireAdmin();
  const data = createRaffleInput.parse(input);
  const [template, pixDetails] = await Promise.all([
    resolveTemplateForCreate(data.messageTemplateId),
    resolvePixDetails({ pix: data.pix, pixName: data.pixName, pixBank: data.pixBank }),
  ]);
  const [created] = await getDb()
    .insert(raffles)
    .values({
      title: data.title,
      prize: data.prize,
      price: data.price.toFixed(2),
      size: data.size,
      drawDate: data.drawDate,
      extraction: data.extraction,
      pix: pixDetails.pix,
      pixName: pixDetails.pixName,
      pixBank: pixDetails.pixBank,
      note: data.note,
      showAnimal: data.showAnimal,
      messageTemplateId: template.id,
      messageTemplateComplete: template.complete,
      messageTemplateAvailable: template.available,
      messageTemplateCharge: template.charge,
      messageTemplateResult: template.result,
    })
    .returning({ id: raffles.id });
  revalidatePath("/");
  revalidatePath("/rifas");
  return created.id;
}

const messageTemplatesInput = z.object({
  raffleId: uuid,
  messageTemplateComplete: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  messageTemplateAvailable: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  messageTemplateCharge: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
  messageTemplateResult: z.string().max(8000).transform((value) => value.replace(/\r\n/g, "\n")),
});

export type MessageTemplatesInput = z.infer<typeof messageTemplatesInput>;

export async function saveMessageTemplates(input: MessageTemplatesInput) {
  await requireAdmin();
  const data = messageTemplatesInput.parse(input);
  const [updated] = await getDb()
    .update(raffles)
    .set({
      messageTemplateComplete: data.messageTemplateComplete,
      messageTemplateAvailable: data.messageTemplateAvailable,
      messageTemplateCharge: data.messageTemplateCharge,
      messageTemplateResult: data.messageTemplateResult,
      updatedAt: new Date(),
    })
    .where(eq(raffles.id, data.raffleId))
    .returning();
  if (!updated) throw new Error("Rifa não encontrada.");
  revalidatePath("/");
  return updated;
}

export async function updateRaffle(input: RaffleInput) {
  await requireAdmin();
  const data = raffleInput.parse(input);
  const current = await getDb()
    .select({ size: raffles.size })
    .from(raffles)
    .where(eq(raffles.id, data.id))
    .limit(1);

  if (!current[0]) throw new Error("Rifa não encontrada.");
  if (current[0].size !== data.size) {
    await getDb().delete(tickets).where(eq(tickets.raffleId, data.id));
  }

  const [updated] = await getDb()
    .update(raffles)
    .set({
      title: data.title,
      prize: data.prize,
      price: data.price.toFixed(2),
      size: data.size,
      drawDate: data.drawDate,
      extraction: data.extraction,
      pix: data.pix,
      pixName: data.pixName,
      pixBank: data.pixBank,
      note: data.note,
      showAnimal: data.showAnimal,
      ...(current[0].size !== data.size ? { drawResult: "", winningNumber: null, winnerCustomerId: null, winnerName: "", resultPublishedAt: null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(raffles.id, data.id))
    .returning();
  return updated;
}

const raffleResultInput = z.object({
  raffleId: uuid,
  drawResult: z.string().transform((value) => value.replace(/\D/g, "")).pipe(z.string().min(2).max(6)),
});

export async function saveRaffleResult(input: z.infer<typeof raffleResultInput>) {
  await requireAdmin();
  const data = raffleResultInput.parse(input);
  const [raffle] = await getDb().select({ size: raffles.size }).from(raffles).where(eq(raffles.id, data.raffleId)).limit(1);
  if (!raffle) throw new Error("Rifa não encontrada.");

  const dozen = Number(data.drawResult.slice(-2));
  const group = dozen === 0 ? 25 : Math.ceil(dozen / 4);
  const winningNumber = raffle.size === 25 ? group : dozen;
  const [winner] = await getDb()
    .select({ customerId: tickets.customerId, buyerName: tickets.buyerName })
    .from(tickets)
    .where(and(eq(tickets.raffleId, data.raffleId), eq(tickets.number, winningNumber)))
    .limit(1);

  const [updated] = await getDb()
    .update(raffles)
    .set({
      drawResult: data.drawResult,
      winningNumber,
      winnerCustomerId: winner?.customerId ?? null,
      winnerName: winner?.buyerName ?? "",
      resultPublishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(raffles.id, data.raffleId))
    .returning();
  return updated;
}

export async function deleteRaffle(id: string) {
  await requireAdmin();
  const deletedId = uuid.parse(id);
  await getDb().delete(raffles).where(eq(raffles.id, deletedId));
  const [remaining] = await getDb().select({ id: raffles.id }).from(raffles).limit(1);
  let replacement = null;
  if (!remaining) {
    const pixDetails = await resolvePixDetails({ pix: "", pixName: "", pixBank: "" });
    [replacement] = await getDb()
      .insert(raffles)
      .values({
        title: "Nova rifa",
        prize: "",
        price: "5.00",
        size: 25,
        pix: pixDetails.pix,
        pixName: pixDetails.pixName,
        pixBank: pixDetails.pixBank,
      })
      .returning();
  }
  revalidatePath("/");
  return { deletedId, replacement };
}

const ticketInput = z.object({
  raffleId: uuid,
  numbers: z.array(z.number().int().min(0).max(99)).min(1).max(100),
  buyerName: z.string().trim().min(1).max(100),
  customerId: uuid.nullable().optional(),
  status,
});

export async function saveTickets(input: z.infer<typeof ticketInput>) {
  await requireAdmin();
  const data = ticketInput.parse(input);
  const [raffle] = await getDb()
    .select({ size: raffles.size })
    .from(raffles)
    .where(eq(raffles.id, data.raffleId))
    .limit(1);
  if (!raffle) throw new Error("Rifa não encontrada.");
  if (data.customerId) {
    const [customer] = await getDb().select({ id: customers.id, name: customers.name }).from(customers).where(eq(customers.id, data.customerId)).limit(1);
    if (!customer) throw new Error("Participante não encontrado.");
    data.buyerName = customer.name;
  }

  const uniqueNumbers = [...new Set(data.numbers)];
  const valid = uniqueNumbers.every((number) =>
    raffle.size === 25 ? number >= 1 && number <= 25 : number >= 0 && number <= 99,
  );
  if (!valid) throw new Error("Há números fora da cartela.");

  const saved = await getDb()
    .insert(tickets)
    .values(
      uniqueNumbers.map((number) => ({
        raffleId: data.raffleId,
        customerId: data.customerId ?? null,
        number,
        buyerName: data.buyerName,
        status: data.status,
      })),
    )
    .onConflictDoUpdate({
      target: [tickets.raffleId, tickets.number],
      set: { buyerName: data.buyerName, customerId: data.customerId ?? null, status: data.status, updatedAt: new Date() },
    })
    .returning();
  return saved;
}

const ticketNumbersInput = z.object({
  raffleId: uuid,
  numbers: z.array(z.number().int().min(0).max(99)).min(1).max(100),
});

export async function markTicketsPaid(input: z.infer<typeof ticketNumbersInput>) {
  await requireAdmin();
  const data = ticketNumbersInput.parse(input);
  const [raffle] = await getDb()
    .select({ size: raffles.size })
    .from(raffles)
    .where(eq(raffles.id, data.raffleId))
    .limit(1);
  if (!raffle) throw new Error("Rifa não encontrada.");

  const uniqueNumbers = [...new Set(data.numbers)];
  const valid = uniqueNumbers.every((number) =>
    raffle.size === 25 ? number >= 1 && number <= 25 : number >= 0 && number <= 99,
  );
  if (!valid) throw new Error("Há números fora da cartela.");

  const selectedNumbers = sql.join(uniqueNumbers.map((number) => sql`${number}`), sql`, `);
  const allAreReserved = sql`(
    select count(*)::int
    from "tickets" as "eligible_ticket"
    where "eligible_ticket"."raffle_id" = ${data.raffleId}
      and "eligible_ticket"."number" in (${selectedNumbers})
      and "eligible_ticket"."status" = 'reserved'
  ) = ${uniqueNumbers.length}`;

  const saved = await getDb()
    .update(tickets)
    .set({ status: "paid", updatedAt: new Date() })
    .where(and(
      eq(tickets.raffleId, data.raffleId),
      inArray(tickets.number, uniqueNumbers),
      eq(tickets.status, "reserved"),
      allAreReserved,
    ))
    .returning();

  if (saved.length !== uniqueNumbers.length) {
    const current = await getDb()
      .select({ number: tickets.number, status: tickets.status })
      .from(tickets)
      .where(and(eq(tickets.raffleId, data.raffleId), inArray(tickets.number, uniqueNumbers)));
    const currentMap = new Map(current.map((ticket) => [ticket.number, ticket.status]));
    const free = uniqueNumbers.filter((number) => !currentMap.has(number));
    const paid = uniqueNumbers.filter((number) => currentMap.get(number) === "paid");
    const details = [
      free.length ? `livres: ${free.map((number) => String(number).padStart(2, "0")).join(", ")}` : "",
      paid.length ? `já pagos: ${paid.map((number) => String(number).padStart(2, "0")).join(", ")}` : "",
    ].filter(Boolean).join("; ");
    throw new Error(`Somente números reservados podem ser marcados como pagos${details ? ` (${details})` : ""}.`);
  }

  return saved;
}

export async function releaseTickets(raffleId: string, numbers: number[]) {
  await requireAdmin();
  const id = uuid.parse(raffleId);
  const clean = z.array(z.number().int().min(0).max(99)).min(1).max(100).parse(numbers);
  const released = await getDb()
    .delete(tickets)
    .where(and(eq(tickets.raffleId, id), inArray(tickets.number, clean)))
    .returning({ number: tickets.number });
  return released.map((ticket) => ticket.number);
}

const customerInput = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().transform((value) => value.replace(/\D/g, "")).pipe(z.string().min(10).max(13)),
  notes: z.string().trim().max(500).default(""),
});

export async function createCustomer(input: z.infer<typeof customerInput>) {
  await requireAdmin();
  const data = customerInput.parse(input);
  const [customer] = await getDb()
    .insert(customers)
    .values(data)
    .onConflictDoUpdate({ target: customers.phone, set: { name: data.name, notes: data.notes, updatedAt: new Date() } })
    .returning();
  return customer;
}

export async function deleteCustomer(id: string) {
  await requireAdmin();
  const customerId = uuid.parse(id);
  await getDb().delete(customers).where(eq(customers.id, customerId));
  return customerId;
}
