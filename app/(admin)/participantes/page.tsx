import { asc, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { customers, raffles, tickets } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { ParticipantsList, type ParticipantSummary } from "./participants-list";

export const dynamic = "force-dynamic";

export default async function ParticipantsPage() {
  await requireAdmin();
  const db = getDb();
  const [allCustomers, ticketRows, winnerRows] = await Promise.all([
    db.select().from(customers).orderBy(asc(customers.name)),
    db.select({
      customerId: tickets.customerId,
      status: tickets.status,
      number: tickets.number,
      raffleId: raffles.id,
      raffleTitle: raffles.title,
      rafflePrice: raffles.price,
      raffleUpdatedAt: raffles.updatedAt,
    }).from(tickets).innerJoin(raffles, eq(tickets.raffleId, raffles.id)).orderBy(desc(raffles.updatedAt)),
    db.select({
      customerId: raffles.winnerCustomerId,
      raffleId: raffles.id,
      raffleTitle: raffles.title,
      drawResult: raffles.drawResult,
      winningNumber: raffles.winningNumber,
      publishedAt: raffles.resultPublishedAt,
    }).from(raffles).where(isNotNull(raffles.winnerCustomerId)).orderBy(desc(raffles.resultPublishedAt)),
  ]);

  const historyByCustomer = new Map<string, Map<string, ParticipantSummary["history"][number]>>();
  for (const row of ticketRows) {
    if (!row.customerId) continue;
    const history = historyByCustomer.get(row.customerId) ?? new Map();
    const item = history.get(row.raffleId) ?? { id: row.raffleId, title: row.raffleTitle, paid: 0, reserved: 0, spent: 0, pending: 0, updatedAt: row.raffleUpdatedAt };
    if (row.status === "paid") { item.paid += 1; item.spent += Number(row.rafflePrice); }
    else { item.reserved += 1; item.pending += Number(row.rafflePrice); }
    history.set(row.raffleId, item);
    historyByCustomer.set(row.customerId, history);
  }

  const winsByCustomer = new Map<string, ParticipantSummary["wins"]>();
  for (const row of winnerRows) {
    if (!row.customerId) continue;
    winsByCustomer.set(row.customerId, [...(winsByCustomer.get(row.customerId) ?? []), {
      raffleId: row.raffleId,
      title: row.raffleTitle,
      drawResult: row.drawResult,
      winningNumber: row.winningNumber,
      publishedAt: row.publishedAt,
    }]);
  }

  const participants: ParticipantSummary[] = allCustomers.map((customer) => {
    const history = [...(historyByCustomer.get(customer.id)?.values() ?? [])];
    const wins = winsByCustomer.get(customer.id) ?? [];
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      notes: customer.notes,
      spent: history.reduce((total, item) => total + item.spent, 0),
      pending: history.reduce((total, item) => total + item.pending, 0),
      paidNumbers: history.reduce((total, item) => total + item.paid, 0),
      reservedNumbers: history.reduce((total, item) => total + item.reserved, 0),
      history,
      wins,
    };
  });

  return <ParticipantsList initialParticipants={participants} />;
}
