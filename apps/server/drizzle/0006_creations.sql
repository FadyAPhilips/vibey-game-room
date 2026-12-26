CREATE TABLE "creation" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"game_id" text NOT NULL,
	"name" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "creation" ADD CONSTRAINT "creation_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "creation_owner_id_idx" ON "creation" USING btree ("owner_id","game_id");