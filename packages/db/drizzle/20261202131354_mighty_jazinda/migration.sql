CREATE TABLE "deployable" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"repo_id" uuid NOT NULL,
	"name" text NOT NULL,
	"path_globs" text[] DEFAULT '{}'::text[] NOT NULL,
	"production_signal" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence_edge" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"from_item_id" uuid NOT NULL,
	"to_item_id" uuid NOT NULL,
	"kind" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence_item" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_id" uuid NOT NULL,
	"source_scope_id" uuid,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"source_version" text NOT NULL,
	"url" text,
	"title" text,
	"state" text NOT NULL,
	"raw_state" text,
	"landed_commit" text,
	"attrs" jsonb DEFAULT '{}' NOT NULL,
	"opened_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence_transition" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"evidence_item_id" uuid NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "link" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"feature_id" uuid NOT NULL,
	"evidence_item_id" uuid NOT NULL,
	"method" text NOT NULL,
	"confidence" real,
	"status" text NOT NULL,
	"decided_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raw_delivery" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_id" uuid NOT NULL,
	"delivery_id" text NOT NULL,
	"event_type" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"headers" jsonb DEFAULT '{}' NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repo" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_scope_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"name" text,
	"url" text,
	"mainline_branch" text DEFAULT 'main' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"config" jsonb DEFAULT '{}' NOT NULL,
	"cursor" jsonb,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_scope" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"name" text,
	"product_group_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"hook_status" text DEFAULT 'unknown' NOT NULL,
	"hook_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_class" (
	"evidence_item_id" uuid PRIMARY KEY,
	"category" text NOT NULL,
	"set_by" uuid,
	"is_automatic" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dependency" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"from_feature_id" uuid NOT NULL,
	"to_feature_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feature" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"problem" text,
	"initiative_id" uuid,
	"product_group_id" uuid NOT NULL,
	"release_id" uuid,
	"owner_id" uuid,
	"gate" text,
	"target_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"product_group_id" uuid,
	"parent_goal_id" uuid,
	"title" text NOT NULL,
	"time_frame" text,
	"owner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "initiative" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"owner_id" uuid,
	"lead_group_id" uuid,
	"target_start" date,
	"target_end" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "initiative_goal" (
	"initiative_id" uuid,
	"goal_id" uuid,
	CONSTRAINT "initiative_goal_pkey" PRIMARY KEY("initiative_id","goal_id")
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"settings" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_group" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "release" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"product_group_id" uuid NOT NULL,
	"name" text NOT NULL,
	"target_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "worker_heartbeat" (
	"worker_id" text PRIMARY KEY,
	"release" text,
	"started_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_edge_uq" ON "evidence_edge" ("from_item_id","to_item_id","kind");--> statement-breakpoint
CREATE INDEX "evidence_edge_to_idx" ON "evidence_edge" ("to_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_item_external_uq" ON "evidence_item" ("source_id","kind","external_id");--> statement-breakpoint
CREATE INDEX "evidence_item_scope_idx" ON "evidence_item" ("source_scope_id");--> statement-breakpoint
CREATE INDEX "evidence_transition_item_idx" ON "evidence_transition" ("evidence_item_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "link_uq" ON "link" ("feature_id","evidence_item_id");--> statement-breakpoint
CREATE INDEX "link_item_idx" ON "link" ("evidence_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "raw_delivery_uq" ON "raw_delivery" ("source_id","delivery_id");--> statement-breakpoint
CREATE INDEX "raw_delivery_received_idx" ON "raw_delivery" ("received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "repo_external_uq" ON "repo" ("source_scope_id","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "source_scope_external_uq" ON "source_scope" ("source_id","kind","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dependency_uq" ON "dependency" ("from_feature_id","to_feature_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "feature_key_uq" ON "feature" ("organization_id","key");--> statement-breakpoint
CREATE INDEX "feature_initiative_idx" ON "feature" ("initiative_id");--> statement-breakpoint
CREATE INDEX "feature_product_group_idx" ON "feature" ("product_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "initiative_key_uq" ON "initiative" ("organization_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "product_group_key_uq" ON "product_group" ("organization_id","key");--> statement-breakpoint
ALTER TABLE "deployable" ADD CONSTRAINT "deployable_repo_id_repo_id_fkey" FOREIGN KEY ("repo_id") REFERENCES "repo"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_edge" ADD CONSTRAINT "evidence_edge_from_item_id_evidence_item_id_fkey" FOREIGN KEY ("from_item_id") REFERENCES "evidence_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_edge" ADD CONSTRAINT "evidence_edge_to_item_id_evidence_item_id_fkey" FOREIGN KEY ("to_item_id") REFERENCES "evidence_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_item" ADD CONSTRAINT "evidence_item_source_id_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_item" ADD CONSTRAINT "evidence_item_source_scope_id_source_scope_id_fkey" FOREIGN KEY ("source_scope_id") REFERENCES "source_scope"("id");--> statement-breakpoint
ALTER TABLE "evidence_transition" ADD CONSTRAINT "evidence_transition_evidence_item_id_evidence_item_id_fkey" FOREIGN KEY ("evidence_item_id") REFERENCES "evidence_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_feature_id_feature_id_fkey" FOREIGN KEY ("feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_evidence_item_id_evidence_item_id_fkey" FOREIGN KEY ("evidence_item_id") REFERENCES "evidence_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "raw_delivery" ADD CONSTRAINT "raw_delivery_source_id_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "repo" ADD CONSTRAINT "repo_source_scope_id_source_scope_id_fkey" FOREIGN KEY ("source_scope_id") REFERENCES "source_scope"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "source" ADD CONSTRAINT "source_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "source_scope" ADD CONSTRAINT "source_scope_source_id_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "source"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_class" ADD CONSTRAINT "work_class_evidence_item_id_evidence_item_id_fkey" FOREIGN KEY ("evidence_item_id") REFERENCES "evidence_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "dependency" ADD CONSTRAINT "dependency_from_feature_id_feature_id_fkey" FOREIGN KEY ("from_feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "dependency" ADD CONSTRAINT "dependency_to_feature_id_feature_id_fkey" FOREIGN KEY ("to_feature_id") REFERENCES "feature"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feature" ADD CONSTRAINT "feature_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "feature" ADD CONSTRAINT "feature_initiative_id_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "initiative"("id");--> statement-breakpoint
ALTER TABLE "feature" ADD CONSTRAINT "feature_product_group_id_product_group_id_fkey" FOREIGN KEY ("product_group_id") REFERENCES "product_group"("id");--> statement-breakpoint
ALTER TABLE "feature" ADD CONSTRAINT "feature_release_id_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "release"("id");--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_product_group_id_product_group_id_fkey" FOREIGN KEY ("product_group_id") REFERENCES "product_group"("id");--> statement-breakpoint
ALTER TABLE "initiative" ADD CONSTRAINT "initiative_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "initiative" ADD CONSTRAINT "initiative_lead_group_id_product_group_id_fkey" FOREIGN KEY ("lead_group_id") REFERENCES "product_group"("id");--> statement-breakpoint
ALTER TABLE "initiative_goal" ADD CONSTRAINT "initiative_goal_initiative_id_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "initiative"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "initiative_goal" ADD CONSTRAINT "initiative_goal_goal_id_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goal"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "product_group" ADD CONSTRAINT "product_group_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "release" ADD CONSTRAINT "release_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id");--> statement-breakpoint
ALTER TABLE "release" ADD CONSTRAINT "release_product_group_id_product_group_id_fkey" FOREIGN KEY ("product_group_id") REFERENCES "product_group"("id");