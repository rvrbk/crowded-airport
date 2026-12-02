-- AlterTable
ALTER TABLE "Thing" ADD COLUMN "category" TEXT;

-- CreateTable
CREATE TABLE "RefreshRun" (
    "id" SERIAL NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "airports" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "stale" INTEGER NOT NULL DEFAULT 0,
    "expired" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "budgetHit" BOOLEAN NOT NULL DEFAULT false,
    "errors" TEXT,

    CONSTRAINT "RefreshRun_pkey" PRIMARY KEY ("id")
);
