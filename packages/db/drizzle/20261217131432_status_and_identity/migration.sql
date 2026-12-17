CREATE TABLE "feature_status" (
	"organization_id" uuid NOT NULL,
	"feature_id" uuid PRIMARY KEY,
	"state" text NOT NULL,
	"progress" real,
	"last_activity_at" timestamp with time zone,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"forecast_date" date,
	"reason" text NOT NULL,
	"evidence_refs" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"rule_version" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feature_status_history" (
	"organization_id" uuid NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"feature_id" uuid NOT NULL,
	"state" text NOT NULL,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"reason" text NOT NULL,
	"rule_version" integer NOT NULL,
	"computed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rollup_status" (
	"organization_id" uuid NOT NULL,
	"subject_type" text,
	"subject_id" uuid,
	"health" text NOT NULL,
	"counts" jsonb DEFAULT '{}' NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rollup_status_pkey" PRIMARY KEY("subject_type","subject_id")
);
--> statement-breakpoint
CREATE TABLE "external_identity" (
	"organization_id" uuid NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"login" text,
	"display_name" text,
	"user_id" uuid,
	"is_bot" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "feature_status_history_feature_idx" ON "feature_status_history" ("feature_id","computed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "external_identity_uq" ON "external_identity" ("source_id","external_id");--> statement-breakpoint
CREATE INDEX "external_identity_user_idx" ON "external_identity" ("user_id");--> statement-breakpoint
ALTER TABLE "feature_status" ADD CONSTRAINT "feature_status_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature_status" ADD CONSTRAINT "feature_status_feature_id_feature_id_fkey" FOREIGN KEY ("feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature_status_history" ADD CONSTRAINT "feature_status_history_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature_status_history" ADD CONSTRAINT "feature_status_history_feature_id_feature_id_fkey" FOREIGN KEY ("feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "rollup_status" ADD CONSTRAINT "rollup_status_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "external_identity" ADD CONSTRAINT "external_identity_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "external_identity" ADD CONSTRAINT "external_identity_source_id_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "external_identity" ADD CONSTRAINT "external_identity_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_decided_by_user_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_class" ADD CONSTRAINT "work_class_set_by_user_id_fkey" FOREIGN KEY ("set_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
-- Row-level security for the new tenant tables, as in tenant_rls.
ALTER TABLE "feature_status" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feature_status" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feature_status"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "feature_status_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feature_status_history" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feature_status_history"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "rollup_status" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rollup_status" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "rollup_status"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "external_identity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "external_identity" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "external_identity"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());
