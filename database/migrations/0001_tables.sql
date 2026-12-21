CREATE SCHEMA "auth";
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"unit_id" uuid,
	"section_id" uuid,
	"status" text NOT NULL,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	CONSTRAINT "accounts_email_key" UNIQUE("email"),
	CONSTRAINT "accounts_email_check" CHECK (char_length("accounts"."email") between 1 and 254),
	CONSTRAINT "accounts_status_check" CHECK ("accounts"."status" in ('invited', 'active', 'deactivated')),
	CONSTRAINT "accounts_assignment" CHECK (case "accounts"."role"
        when 'resident' then "accounts"."unit_id" is not null and "accounts"."section_id" is null
        when 'guard' then "accounts"."section_id" is not null and "accounts"."unit_id" is null
        else false
      end),
	CONSTRAINT "accounts_activation" CHECK (case "accounts"."status"
        when 'invited' then "accounts"."code_hash" is not null and "accounts"."code_expires_at" is not null
        else "accounts"."code_hash" is null and "accounts"."code_expires_at" is null
      end)
);
--> statement-breakpoint
CREATE TABLE "admin_scopes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"residential_id" uuid,
	"section_id" uuid,
	"subdivision_id" uuid,
	CONSTRAINT "admin_scopes_target_key" UNIQUE NULLS NOT DISTINCT("user_id","residential_id","section_id","subdivision_id"),
	CONSTRAINT "admin_scopes_one_target" CHECK (num_nonnulls("admin_scopes"."residential_id", "admin_scopes"."section_id", "admin_scopes"."subdivision_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "assistant_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_asked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "audit_entries_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"action" text NOT NULL,
	"section_id" uuid,
	"subdivision_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"account_id" uuid,
	CONSTRAINT "audit_entries_seq_key" UNIQUE("seq"),
	CONSTRAINT "audit_entries_action_object" CHECK (case "audit_entries"."action"
        when 'SUBDIVISION_CREATED' then "audit_entries"."subdivision_id" is not null and "audit_entries"."section_id" is not null
        when 'UNIT_BATCH_CREATED' then "audit_entries"."subdivision_id" is not null
        when 'RULEBOOK_CREATED' then "audit_entries"."subdivision_id" is not null
        when 'RULE_ARTICLE_PUBLISHED' then "audit_entries"."subdivision_id" is not null
        when 'RULE_ARTICLE_EDITED' then "audit_entries"."subdivision_id" is not null
        when 'RULE_ARTICLE_WITHDRAWN' then "audit_entries"."subdivision_id" is not null
        when 'ACCOUNT_INVITED' then "audit_entries"."account_id" is not null
        when 'ACCOUNT_ACTIVATED' then "audit_entries"."account_id" is not null
        when 'ACCOUNT_DEACTIVATED' then "audit_entries"."account_id" is not null
        else false
      end)
);
--> statement-breakpoint
CREATE TABLE "auth"."credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider_id" text NOT NULL,
	"account_id" text NOT NULL,
	"password" text,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credentials_provider_id_account_id_key" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "auth"."rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limits_key_key" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "residentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rulebook_id" uuid NOT NULL,
	"subdivision_id" uuid NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"body" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "rule_articles_id_subdivision_id_key" UNIQUE("id","subdivision_id"),
	CONSTRAINT "rule_articles_title_check" CHECK (char_length("rule_articles"."title") between 1 and 80),
	CONSTRAINT "rule_articles_body_check" CHECK (char_length("rule_articles"."body") between 1 and 10000),
	CONSTRAINT "rule_articles_version_check" CHECK ("rule_articles"."version" >= 1),
	CONSTRAINT "rule_articles_status_check" CHECK ("rule_articles"."status" in ('pending', 'indexed', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "rule_chunks" (
	"article_id" uuid NOT NULL,
	"subdivision_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(1024) NOT NULL,
	CONSTRAINT "rule_chunks_article_id_position_pk" PRIMARY KEY("article_id","position"),
	CONSTRAINT "rule_chunks_position_check" CHECK ("rule_chunks"."position" >= 0),
	CONSTRAINT "rule_chunks_content_check" CHECK (char_length("rule_chunks"."content") between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "rulebooks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subdivision_id" uuid NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	CONSTRAINT "rulebooks_subdivision_id_normalized_name_key" UNIQUE("subdivision_id","normalized_name"),
	CONSTRAINT "rulebooks_id_subdivision_id_key" UNIQUE("id","subdivision_id"),
	CONSTRAINT "rulebooks_name_check" CHECK (char_length("rulebooks"."name") between 1 and 80)
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"residential_id" uuid NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	CONSTRAINT "sections_residential_id_normalized_name_key" UNIQUE("residential_id","normalized_name")
);
--> statement-breakpoint
CREATE TABLE "auth"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "subdivisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"section_id" uuid NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	CONSTRAINT "subdivisions_section_id_normalized_name_key" UNIQUE("section_id","normalized_name"),
	CONSTRAINT "subdivisions_normalized_name_check" CHECK (char_length("subdivisions"."normalized_name") between 1 and 80)
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subdivision_id" uuid NOT NULL,
	"label" text NOT NULL,
	"normalized_label" text NOT NULL,
	CONSTRAINT "units_subdivision_id_normalized_label_key" UNIQUE("subdivision_id","normalized_label"),
	CONSTRAINT "units_normalized_label_check" CHECK (char_length("units"."normalized_label") between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "auth"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_key" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth"."verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_scopes" ADD CONSTRAINT "admin_scopes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_scopes" ADD CONSTRAINT "admin_scopes_residential_id_residentials_id_fk" FOREIGN KEY ("residential_id") REFERENCES "public"."residentials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_scopes" ADD CONSTRAINT "admin_scopes_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_scopes" ADD CONSTRAINT "admin_scopes_subdivision_id_subdivisions_id_fk" FOREIGN KEY ("subdivision_id") REFERENCES "public"."subdivisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_threads" ADD CONSTRAINT "assistant_threads_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_subdivision_id_subdivisions_id_fk" FOREIGN KEY ("subdivision_id") REFERENCES "public"."subdivisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."credentials" ADD CONSTRAINT "credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_articles" ADD CONSTRAINT "rule_articles_rulebook_fk" FOREIGN KEY ("rulebook_id","subdivision_id") REFERENCES "public"."rulebooks"("id","subdivision_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_chunks" ADD CONSTRAINT "rule_chunks_article_fk" FOREIGN KEY ("article_id","subdivision_id") REFERENCES "public"."rule_articles"("id","subdivision_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rulebooks" ADD CONSTRAINT "rulebooks_subdivision_id_subdivisions_id_fk" FOREIGN KEY ("subdivision_id") REFERENCES "public"."subdivisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_residential_id_residentials_id_fk" FOREIGN KEY ("residential_id") REFERENCES "public"."residentials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subdivisions" ADD CONSTRAINT "subdivisions_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_subdivision_id_subdivisions_id_fk" FOREIGN KEY ("subdivision_id") REFERENCES "public"."subdivisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_unit_id_index" ON "accounts" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "accounts_section_id_index" ON "accounts" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "assistant_threads_owner_id_last_asked_at_index" ON "assistant_threads" USING btree ("owner_id","last_asked_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "assistant_threads_last_asked_at_index" ON "assistant_threads" USING btree ("last_asked_at");--> statement-breakpoint
CREATE INDEX "audit_entries_section_id_index" ON "audit_entries" USING btree ("section_id");--> statement-breakpoint
CREATE INDEX "audit_entries_subdivision_id_index" ON "audit_entries" USING btree ("subdivision_id");--> statement-breakpoint
CREATE INDEX "audit_entries_account_id_index" ON "audit_entries" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "credentials_user_id_index" ON "auth"."credentials" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rule_articles_title_key" ON "rule_articles" USING btree ("rulebook_id","normalized_title") WHERE "rule_articles"."status" <> 'withdrawn';--> statement-breakpoint
CREATE INDEX "rule_chunks_subdivision_id_index" ON "rule_chunks" USING btree ("subdivision_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "auth"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verifications_identifier_index" ON "auth"."verifications" USING btree ("identifier");