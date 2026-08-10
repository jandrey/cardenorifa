ALTER TABLE "app_settings" ADD COLUMN "default_pix_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "default_pix_bank" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "pix_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "pix_bank" text DEFAULT '' NOT NULL;