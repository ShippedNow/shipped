CREATE TABLE "feature_key_alias" (
	"organization_id" uuid,
	"alias" text,
	"feature_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feature_key_alias_pkey" PRIMARY KEY("organization_id","alias")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"actor_id" uuid,
	"actor_name" text,
	"client" text NOT NULL,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feature" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "feature" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "goal" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "goal" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "initiative" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "initiative" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "initiative" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "feature_key_prefix" text NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "next_feature_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "next_initiative_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_group" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_group" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "release" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "release" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "dependency_to_idx" ON "dependency" ("to_feature_id");--> statement-breakpoint
CREATE INDEX "feature_release_idx" ON "feature" ("release_id");--> statement-breakpoint
CREATE INDEX "feature_key_alias_feature_idx" ON "feature_key_alias" ("feature_id");--> statement-breakpoint
CREATE INDEX "goal_parent_idx" ON "goal" ("parent_goal_id");--> statement-breakpoint
CREATE INDEX "initiative_goal_goal_idx" ON "initiative_goal" ("goal_id");--> statement-breakpoint
CREATE INDEX "release_product_group_idx" ON "release" ("product_group_id");--> statement-breakpoint
CREATE INDEX "audit_log_subject_idx" ON "audit_log" ("subject_type","subject_id","at");--> statement-breakpoint
CREATE INDEX "audit_log_org_at_idx" ON "audit_log" ("organization_id","at");--> statement-breakpoint
ALTER TABLE "feature" ADD CONSTRAINT "feature_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "feature_key_alias" ADD CONSTRAINT "feature_key_alias_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "feature_key_alias" ADD CONSTRAINT "feature_key_alias_feature_id_feature_id_fkey" FOREIGN KEY ("feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_parent_goal_id_goal_id_fkey" FOREIGN KEY ("parent_goal_id") REFERENCES "goal"("id");--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "initiative" ADD CONSTRAINT "initiative_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_user_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "dependency" ADD CONSTRAINT "dependency_not_self" CHECK ("from_feature_id" <> "to_feature_id");--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_not_own_parent" CHECK ("parent_goal_id" is distinct from "id");--> statement-breakpoint
ALTER TABLE "initiative" ADD CONSTRAINT "initiative_dates_ordered" CHECK ("target_start" is null or "target_end" is null or "target_start" <= "target_end");