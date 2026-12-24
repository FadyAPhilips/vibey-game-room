CREATE TABLE "match" (
	"id" text PRIMARY KEY NOT NULL,
	"room_code" text NOT NULL,
	"game_id" text NOT NULL,
	"game_version" integer NOT NULL,
	"seats" text[] NOT NULL,
	"state" jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"left_by" text
);
--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_room_code_room_code_fk" FOREIGN KEY ("room_code") REFERENCES "public"."room"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_room_code_idx" ON "match" USING btree ("room_code","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "match_one_active_per_room" ON "match" USING btree ("room_code") WHERE ended_at IS NULL;