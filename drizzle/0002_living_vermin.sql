ALTER TABLE "raffles" ADD COLUMN "draw_result" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "winning_number" integer;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "winner_customer_id" uuid;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "winner_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "result_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "raffles" ADD CONSTRAINT "raffles_winner_customer_id_customers_id_fk" FOREIGN KEY ("winner_customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raffles" ADD CONSTRAINT "raffle_winning_number_check" CHECK ("raffles"."winning_number" is null or "raffles"."winning_number" between 0 and 99);