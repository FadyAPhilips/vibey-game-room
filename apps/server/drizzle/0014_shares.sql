CREATE TABLE "share" (
	"code" text PRIMARY KEY NOT NULL,
	"creation_id" text,
	"preset_id" text,
	CONSTRAINT "share_creation_id_unique" UNIQUE("creation_id"),
	CONSTRAINT "share_preset_id_unique" UNIQUE("preset_id"),
	CONSTRAINT "share_one_thing" CHECK (num_nonnulls("share"."creation_id", "share"."preset_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "result" ADD COLUMN "creation" jsonb;--> statement-breakpoint
ALTER TABLE "share" ADD CONSTRAINT "share_creation_id_creation_id_fk" FOREIGN KEY ("creation_id") REFERENCES "public"."creation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share" ADD CONSTRAINT "share_preset_id_preset_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."preset"("id") ON DELETE cascade ON UPDATE no action;