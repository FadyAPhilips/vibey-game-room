ALTER TABLE "room" ADD COLUMN "used_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "room_used_at_idx" ON "room" USING btree ("used_at");