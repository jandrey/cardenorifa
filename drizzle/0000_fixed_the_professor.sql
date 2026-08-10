CREATE TYPE "public"."ticket_status" AS ENUM('reserved', 'paid');--> statement-breakpoint
CREATE TABLE "raffles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text DEFAULT 'Rifa do bicho' NOT NULL,
	"prize" text DEFAULT '' NOT NULL,
	"price" numeric(10, 2) DEFAULT '0' NOT NULL,
	"size" integer DEFAULT 25 NOT NULL,
	"draw_date" text DEFAULT '' NOT NULL,
	"extraction" text DEFAULT '1º prêmio da Loteria Federal' NOT NULL,
	"pix" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"show_animal" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "raffle_size_check" CHECK ("raffles"."size" in (25, 100))
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raffle_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"buyer_name" text NOT NULL,
	"status" "ticket_status" DEFAULT 'reserved' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_number_check" CHECK ("tickets"."number" between 0 and 99)
);
--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_raffle_id_raffles_id_fk" FOREIGN KEY ("raffle_id") REFERENCES "public"."raffles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "raffles_created_at_idx" ON "raffles" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_raffle_number_unique" ON "tickets" USING btree ("raffle_id","number");--> statement-breakpoint
CREATE INDEX "tickets_raffle_idx" ON "tickets" USING btree ("raffle_id");