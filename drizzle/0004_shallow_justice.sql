CREATE TABLE "message_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"complete" text DEFAULT '' NOT NULL,
	"available" text DEFAULT '' NOT NULL,
	"charge" text DEFAULT '' NOT NULL,
	"result" text DEFAULT '' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "raffles" ADD COLUMN "message_template_id" uuid;--> statement-breakpoint
CREATE INDEX "message_templates_default_idx" ON "message_templates" USING btree ("is_default");--> statement-breakpoint
ALTER TABLE "raffles" ADD CONSTRAINT "raffles_message_template_id_message_templates_id_fk" FOREIGN KEY ("message_template_id") REFERENCES "public"."message_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "raffles_message_template_idx" ON "raffles" USING btree ("message_template_id");