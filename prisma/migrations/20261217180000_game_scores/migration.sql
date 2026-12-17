-- CreateTable
CREATE TABLE "GameScore" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "iata" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "marked" INTEGER NOT NULL DEFAULT 0,
    "lines" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GameScore_iata_day_idx" ON "GameScore"("iata", "day");

-- CreateIndex
CREATE UNIQUE INDEX "GameScore_user_id_iata_game_day_key" ON "GameScore"("user_id", "iata", "game", "day");

-- AddForeignKey
ALTER TABLE "GameScore" ADD CONSTRAINT "GameScore_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameScore" ADD CONSTRAINT "GameScore_iata_fkey" FOREIGN KEY ("iata") REFERENCES "Airport"("iata") ON DELETE RESTRICT ON UPDATE CASCADE;
