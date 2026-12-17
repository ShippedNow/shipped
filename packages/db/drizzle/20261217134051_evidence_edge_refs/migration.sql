ALTER TABLE "evidence_item" ADD COLUMN "edge_refs" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE INDEX "evidence_item_edge_refs_idx" ON "evidence_item" USING gin ("edge_refs");