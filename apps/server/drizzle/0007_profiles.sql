CREATE TABLE "friend_link" (
	"user_id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	CONSTRAINT "friend_link_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "friendship" (
	"from_id" text NOT NULL,
	"to_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "friendship_from_id_to_id_pk" PRIMARY KEY("from_id","to_id")
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"room_code" text NOT NULL,
	"to_id" text NOT NULL,
	"from_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_room_code_to_id_pk" PRIMARY KEY("room_code","to_id")
);
--> statement-breakpoint
CREATE TABLE "result" (
	"id" text PRIMARY KEY NOT NULL,
	"game_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"left_by" text
);
--> statement-breakpoint
CREATE TABLE "result_player" (
	"result_id" text NOT NULL,
	"seat" integer NOT NULL,
	"user_id" text NOT NULL,
	"outcome" text NOT NULL,
	"score" integer,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "result_player_result_id_seat_pk" PRIMARY KEY("result_id","seat")
);
--> statement-breakpoint
ALTER TABLE "friend_link" ADD CONSTRAINT "friend_link_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_from_id_user_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_to_id_user_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_room_code_room_code_fk" FOREIGN KEY ("room_code") REFERENCES "public"."room"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_to_id_user_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_from_id_user_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result" ADD CONSTRAINT "result_left_by_user_id_fk" FOREIGN KEY ("left_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result_player" ADD CONSTRAINT "result_player_result_id_result_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."result"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result_player" ADD CONSTRAINT "result_player_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friendship_to_id_idx" ON "friendship" USING btree ("to_id");--> statement-breakpoint
CREATE UNIQUE INDEX "friendship_one_per_pair" ON "friendship" USING btree (least("from_id", "to_id"),greatest("from_id", "to_id"));--> statement-breakpoint
CREATE INDEX "invitation_to_id_idx" ON "invitation" USING btree ("to_id");--> statement-breakpoint
CREATE INDEX "result_player_user_id_idx" ON "result_player" USING btree ("user_id");