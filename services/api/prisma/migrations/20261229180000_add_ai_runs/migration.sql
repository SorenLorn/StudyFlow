-- AlterTable
ALTER TABLE "documents" ADD COLUMN "failure_reason" TEXT;

-- CreateTable
CREATE TABLE "ai_runs" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "policy" TEXT NOT NULL DEFAULT 'ask',
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "input" TEXT NOT NULL,
    "document_ids" JSONB,
    "summary" TEXT,
    "error" JSONB,
    "pending_approval" JSONB,
    "usage" JSONB,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_runs_workspace_id_user_id_idempotency_key_key" ON "ai_runs"("workspace_id", "user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "ai_runs_workspace_id_created_at_idx" ON "ai_runs"("workspace_id", "created_at");

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
