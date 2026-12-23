-- AlterTable
ALTER TABLE "group_game" ADD COLUMN     "achievementsSyncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "milestone" (
    "id" TEXT NOT NULL,
    "groupGameId" TEXT NOT NULL,
    "apiName" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "isFinal" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "achievement_unlock" (
    "userId" TEXT NOT NULL,
    "steamAppId" INTEGER NOT NULL,
    "apiName" TEXT NOT NULL,
    "unlockedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "achievement_unlock_pkey" PRIMARY KEY ("userId","steamAppId","apiName")
);

-- CreateIndex
CREATE INDEX "milestone_groupGameId_order_idx" ON "milestone"("groupGameId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "milestone_groupGameId_apiName_key" ON "milestone"("groupGameId", "apiName");

-- CreateIndex
CREATE INDEX "achievement_unlock_steamAppId_idx" ON "achievement_unlock"("steamAppId");

-- AddForeignKey
ALTER TABLE "milestone" ADD CONSTRAINT "milestone_groupGameId_fkey" FOREIGN KEY ("groupGameId") REFERENCES "group_game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement_unlock" ADD CONSTRAINT "achievement_unlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
