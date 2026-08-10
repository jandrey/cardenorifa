import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const ticketStatus = pgEnum("ticket_status", ["reserved", "paid"]);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull().default("Administrador"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminId: uuid("admin_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("admin_sessions_admin_idx").on(table.adminId), index("admin_sessions_expires_idx").on(table.expiresAt)],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull().unique(),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("customers_name_idx").on(table.name)],
);

export const messageTemplates = pgTable(
  "message_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    complete: text("complete").notNull().default(""),
    available: text("available").notNull().default(""),
    charge: text("charge").notNull().default(""),
    result: text("result").notNull().default(""),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("message_templates_default_idx").on(table.isDefault)],
);

/** Singleton row for account-wide defaults (Pix, etc.). */
export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  defaultPix: text("default_pix").notNull().default(""),
  defaultPixName: text("default_pix_name").notNull().default(""),
  defaultPixBank: text("default_pix_bank").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const raffles = pgTable(
  "raffles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull().default("Rifa do bicho"),
    prize: text("prize").notNull().default(""),
    price: numeric("price", { precision: 10, scale: 2 }).notNull().default("0"),
    size: integer("size").notNull().default(25),
    drawDate: text("draw_date").notNull().default(""),
    extraction: text("extraction").notNull().default("1º prêmio da Loteria Federal"),
    pix: text("pix").notNull().default(""),
    pixName: text("pix_name").notNull().default(""),
    pixBank: text("pix_bank").notNull().default(""),
    note: text("note").notNull().default(""),
    showAnimal: boolean("show_animal").notNull().default(true),
    messageTemplateId: uuid("message_template_id").references(() => messageTemplates.id, { onDelete: "set null" }),
    messageTemplateComplete: text("message_template_complete").notNull().default(""),
    messageTemplateAvailable: text("message_template_available").notNull().default(""),
    messageTemplateCharge: text("message_template_charge").notNull().default(""),
    messageTemplateResult: text("message_template_result").notNull().default(""),
    drawResult: text("draw_result").notNull().default(""),
    winningNumber: integer("winning_number"),
    winnerCustomerId: uuid("winner_customer_id").references(() => customers.id, { onDelete: "set null" }),
    winnerName: text("winner_name").notNull().default(""),
    resultPublishedAt: timestamp("result_published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("raffle_size_check", sql`${table.size} in (25, 100)`),
    check("raffle_winning_number_check", sql`${table.winningNumber} is null or ${table.winningNumber} between 0 and 99`),
    index("raffles_created_at_idx").on(table.createdAt),
    index("raffles_message_template_idx").on(table.messageTemplateId),
  ],
);

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    raffleId: uuid("raffle_id")
      .notNull()
      .references(() => raffles.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    number: integer("number").notNull(),
    buyerName: text("buyer_name").notNull(),
    status: ticketStatus("status").notNull().default("reserved"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("tickets_raffle_number_unique").on(table.raffleId, table.number),
    index("tickets_raffle_idx").on(table.raffleId),
    check("ticket_number_check", sql`${table.number} between 0 and 99`),
  ],
);

export type Raffle = typeof raffles.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type MessageTemplate = typeof messageTemplates.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
