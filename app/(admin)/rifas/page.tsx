import { desc, sql } from "drizzle-orm";
import { ensureAppSettings } from "@/app/settings-actions";
import { ensureDefaultMessageTemplate } from "@/app/template-actions";
import { getDb } from "@/db";
import { raffles, tickets } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { RafflesList } from "./raffles-list";

export const dynamic = "force-dynamic";

export default async function RafflesPage() {
  await requireAdmin();

  const [items, templates, settings] = await Promise.all([
    getDb()
      .select({
        id: raffles.id,
        title: raffles.title,
        prize: raffles.prize,
        price: raffles.price,
        size: raffles.size,
        drawDate: raffles.drawDate,
        drawResult: raffles.drawResult,
        resultPublishedAt: raffles.resultPublishedAt,
        updatedAt: raffles.updatedAt,
        soldCount: sql<number>`count(${tickets.id})::int`,
        paidCount: sql<number>`count(${tickets.id}) filter (where ${tickets.status} = 'paid')::int`,
      })
      .from(raffles)
      .leftJoin(tickets, sql`${tickets.raffleId} = ${raffles.id}`)
      .groupBy(raffles.id)
      .orderBy(desc(raffles.updatedAt)),
    ensureDefaultMessageTemplate(),
    ensureAppSettings(),
  ]);

  return (
    <RafflesList
      initialItems={items}
      templates={templates.map((template) => ({
        id: template.id,
        name: template.name,
        isDefault: template.isDefault,
      }))}
      defaultPix={{
        pix: settings.defaultPix,
        pixName: settings.defaultPixName,
        pixBank: settings.defaultPixBank,
      }}
    />
  );
}
