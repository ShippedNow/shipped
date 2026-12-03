-- Row-level security: every organization's rows are invisible to every other organization.
-- The app sets app.org_id for each transaction (see withOrg in @shipped/planning). A transaction
-- that sets nothing sees nothing, so a query that forgets its organization filter fails closed.
-- app.rls_bypass is for the few cross-organization paths: creating an organization, listing a
-- person's memberships, webhook intake by installation, and the worker.
-- FORCE applies the policies to the table owner too. Superusers and BYPASSRLS roles still skip
-- them, which is why tests and Fly connect as an ordinary role.
CREATE OR REPLACE FUNCTION shipped_org_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.org_id', true), '')::uuid
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION shipped_rls_bypass() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.rls_bypass', true), '') = 'on'
$$;--> statement-breakpoint
ALTER TABLE "organization" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "organization"
  USING (shipped_rls_bypass() OR "id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "member" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "member"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "product_group" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product_group" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "product_group"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "goal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "goal" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "goal"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "initiative" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "initiative" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "initiative"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "initiative_goal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "initiative_goal" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "initiative_goal"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "release" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "release" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "release"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "feature" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feature" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feature"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "feature_key_alias" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feature_key_alias" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feature_key_alias"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "dependency" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dependency" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "dependency"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "source" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "source" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "source"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "source_scope" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "source_scope" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "source_scope"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "repo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "repo" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "repo"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "deployable" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deployable" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "deployable"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "raw_delivery" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "raw_delivery" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "raw_delivery"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "evidence_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evidence_item" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "evidence_item"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "evidence_transition" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evidence_transition" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "evidence_transition"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "evidence_edge" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evidence_edge" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "evidence_edge"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "link"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "work_class" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "work_class" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "work_class"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_log" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "audit_log"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "invitation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invitation" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "invitation"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());--> statement-breakpoint
ALTER TABLE "github_app" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "github_app" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "github_app"
  USING (shipped_rls_bypass() OR "organization_id" = shipped_org_id())
  WITH CHECK (shipped_rls_bypass() OR "organization_id" = shipped_org_id());
