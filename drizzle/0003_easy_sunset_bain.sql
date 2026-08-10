ALTER TABLE "raffles" ADD COLUMN "message_template_complete" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "message_template_available" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "message_template_charge" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "message_template_result" text DEFAULT '' NOT NULL;