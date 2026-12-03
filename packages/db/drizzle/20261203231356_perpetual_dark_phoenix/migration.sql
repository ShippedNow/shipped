CREATE TABLE "email_domain_rule" (
	"domain" text PRIMARY KEY,
	"kind" text NOT NULL,
	"note" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_audit" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"actor_id" uuid,
	"actor_email" text NOT NULL,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"subject_label" text,
	"detail" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "domain" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "suspended_reason" text;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_domain_uq" ON "organization" ("domain");--> statement-breakpoint
CREATE INDEX "platform_audit_at_idx" ON "platform_audit" ("at");--> statement-breakpoint
ALTER TABLE "email_domain_rule" ADD CONSTRAINT "email_domain_rule_created_by_id_user_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "platform_audit" ADD CONSTRAINT "platform_audit_actor_id_user_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "source" DROP CONSTRAINT "source_organization_id_organization_id_fkey", ADD CONSTRAINT "source_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature" DROP CONSTRAINT "feature_organization_id_organization_id_fkey", ADD CONSTRAINT "feature_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal" DROP CONSTRAINT "goal_organization_id_organization_id_fkey", ADD CONSTRAINT "goal_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "initiative" DROP CONSTRAINT "initiative_organization_id_organization_id_fkey", ADD CONSTRAINT "initiative_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "product_group" DROP CONSTRAINT "product_group_organization_id_organization_id_fkey", ADD CONSTRAINT "product_group_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "release" DROP CONSTRAINT "release_organization_id_organization_id_fkey", ADD CONSTRAINT "release_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature_key_alias" DROP CONSTRAINT "feature_key_alias_organization_id_organization_id_fkey", ADD CONSTRAINT "feature_key_alias_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_organization_id_organization_id_fkey", ADD CONSTRAINT "audit_log_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "github_app" DROP CONSTRAINT "github_app_organization_id_organization_id_fkey", ADD CONSTRAINT "github_app_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitation" DROP CONSTRAINT "invitation_organization_id_organization_id_fkey", ADD CONSTRAINT "invitation_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "deployable" DROP CONSTRAINT "deployable_organization_id_organization_id_fkey", ADD CONSTRAINT "deployable_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_edge" DROP CONSTRAINT "evidence_edge_organization_id_organization_id_fkey", ADD CONSTRAINT "evidence_edge_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_item" DROP CONSTRAINT "evidence_item_organization_id_organization_id_fkey", ADD CONSTRAINT "evidence_item_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_transition" DROP CONSTRAINT "evidence_transition_organization_id_organization_id_fkey", ADD CONSTRAINT "evidence_transition_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "link" DROP CONSTRAINT "link_organization_id_organization_id_fkey", ADD CONSTRAINT "link_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "raw_delivery" DROP CONSTRAINT "raw_delivery_organization_id_organization_id_fkey", ADD CONSTRAINT "raw_delivery_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "repo" DROP CONSTRAINT "repo_organization_id_organization_id_fkey", ADD CONSTRAINT "repo_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "source_scope" DROP CONSTRAINT "source_scope_organization_id_organization_id_fkey", ADD CONSTRAINT "source_scope_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_class" DROP CONSTRAINT "work_class_organization_id_organization_id_fkey", ADD CONSTRAINT "work_class_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "dependency" DROP CONSTRAINT "dependency_organization_id_organization_id_fkey", ADD CONSTRAINT "dependency_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "initiative_goal" DROP CONSTRAINT "initiative_goal_organization_id_organization_id_fkey", ADD CONSTRAINT "initiative_goal_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;