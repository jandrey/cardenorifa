import { asc, desc, eq } from "drizzle-orm";
import { RaffleDashboard } from "@/app/raffle-dashboard";
import { ensureAppSettings } from "@/app/settings-actions";
import { ensureDefaultMessageTemplate } from "@/app/template-actions";
import { getDb } from "@/db";
import { customers, raffles, tickets } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ rifa?: string }> };

export default async function Home({ searchParams }: PageProps) {
  await requireAdmin();
  const params = await searchParams;
  const db = getDb();
  const [templates, settings, initialRaffles] = await Promise.all([
    ensureDefaultMessageTemplate(),
    ensureAppSettings(),
    db.select().from(raffles).orderBy(desc(raffles.createdAt)),
  ]);
  let allRaffles = initialRaffles;

  if (!allRaffles.length) {
    const defaultTemplate = templates.find((item) => item.isDefault) ?? templates[0];
    const [created] = await db
      .insert(raffles)
      .values({
        title: "Rifa do bicho",
        prize: "Prêmio surpresa",
        price: "5.00",
        size: 25,
        pix: settings.defaultPix,
        pixName: settings.defaultPixName,
        pixBank: settings.defaultPixBank,
        messageTemplateId: defaultTemplate?.id ?? null,
        messageTemplateComplete: defaultTemplate?.complete ?? "",
        messageTemplateAvailable: defaultTemplate?.available ?? "",
        messageTemplateCharge: defaultTemplate?.charge ?? "",
        messageTemplateResult: defaultTemplate?.result ?? "",
      })
      .returning();
    allRaffles = [created];
  }

  const selected = allRaffles.find((raffle) => raffle.id === params.rifa) ?? allRaffles[0];
  const [raffleTickets, allCustomers] = await Promise.all([
    db.select().from(tickets).where(eq(tickets.raffleId, selected.id)).orderBy(asc(tickets.number)),
    db.select().from(customers).orderBy(asc(customers.name)),
  ]);

  const defaultPix = {
    pix: settings.defaultPix,
    pixName: settings.defaultPixName,
    pixBank: settings.defaultPixBank,
  };

  return (
    <RaffleDashboard
      key={selected.id}
      raffles={allRaffles}
      raffle={selected}
      tickets={raffleTickets}
      customers={allCustomers}
      templates={templates.map((template) => ({
        id: template.id,
        name: template.name,
        isDefault: template.isDefault,
      }))}
      defaultPix={defaultPix}
    />
  );
}
