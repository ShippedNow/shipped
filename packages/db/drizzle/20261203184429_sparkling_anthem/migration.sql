CREATE TABLE "member" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "deployable" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_edge" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_item" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "evidence_transition" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "link" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "raw_delivery" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "source_scope" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "work_class" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "dependency" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "initiative_goal" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
-- Fill organization_id from each row's parent, in dependency order. Before this migration an
-- instance held one organization, so rows with no parent take that one.
UPDATE "invitation" SET "organization_id" = (SELECT "id" FROM "organization" ORDER BY "created_at" LIMIT 1);--> statement-breakpoint
DELETE FROM "invitation" WHERE "organization_id" IS NULL;--> statement-breakpoint
UPDATE "source_scope" t SET "organization_id" = s."organization_id" FROM "source" s WHERE s."id" = t."source_id";--> statement-breakpoint
UPDATE "repo" t SET "organization_id" = s."organization_id" FROM "source_scope" s WHERE s."id" = t."source_scope_id";--> statement-breakpoint
UPDATE "deployable" t SET "organization_id" = r."organization_id" FROM "repo" r WHERE r."id" = t."repo_id";--> statement-breakpoint
UPDATE "raw_delivery" t SET "organization_id" = s."organization_id" FROM "source" s WHERE s."id" = t."source_id";--> statement-breakpoint
UPDATE "evidence_item" t SET "organization_id" = s."organization_id" FROM "source" s WHERE s."id" = t."source_id";--> statement-breakpoint
UPDATE "evidence_transition" t SET "organization_id" = e."organization_id" FROM "evidence_item" e WHERE e."id" = t."evidence_item_id";--> statement-breakpoint
UPDATE "evidence_edge" t SET "organization_id" = e."organization_id" FROM "evidence_item" e WHERE e."id" = t."from_item_id";--> statement-breakpoint
UPDATE "work_class" t SET "organization_id" = e."organization_id" FROM "evidence_item" e WHERE e."id" = t."evidence_item_id";--> statement-breakpoint
UPDATE "link" t SET "organization_id" = f."organization_id" FROM "feature" f WHERE f."id" = t."feature_id";--> statement-breakpoint
UPDATE "dependency" t SET "organization_id" = f."organization_id" FROM "feature" f WHERE f."id" = t."from_feature_id";--> statement-breakpoint
UPDATE "initiative_goal" t SET "organization_id" = i."organization_id" FROM "initiative" i WHERE i."id" = t."initiative_id";--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "deployable" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_edge" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_item" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_transition" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "link" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "raw_delivery" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "repo" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "source_scope" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "work_class" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "dependency" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "initiative_goal" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
-- Everyone on a single-organization instance becomes a member of it. Instance admins become
-- organization admins too, and stay platform admins (user.role).
INSERT INTO "member" ("organization_id", "user_id", "role")
SELECT o."id", u."id", CASE WHEN u."role" = 'admin' THEN 'admin' ELSE 'member' END
FROM "user" u CROSS JOIN (SELECT "id" FROM "organization" ORDER BY "created_at" LIMIT 1) o;--> statement-breakpoint
UPDATE "invitation" SET "role" = 'member' WHERE "role" = 'user';--> statement-breakpoint
ALTER TABLE "invitation" ALTER COLUMN "role" SET DEFAULT 'member';--> statement-breakpoint
CREATE INDEX "invitation_org_idx" ON "invitation" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_org_user_uq" ON "member" ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "member_user_idx" ON "member" ("user_id");--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "deployable" ADD CONSTRAINT "deployable_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "evidence_edge" ADD CONSTRAINT "evidence_edge_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "evidence_item" ADD CONSTRAINT "evidence_item_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "evidence_transition" ADD CONSTRAINT "evidence_transition_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "raw_delivery" ADD CONSTRAINT "raw_delivery_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "repo" ADD CONSTRAINT "repo_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "source_scope" ADD CONSTRAINT "source_scope_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "work_class" ADD CONSTRAINT "work_class_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "dependency" ADD CONSTRAINT "dependency_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "initiative_goal" ADD CONSTRAINT "initiative_goal_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;