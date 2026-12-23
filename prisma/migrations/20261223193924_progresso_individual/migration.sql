-- AlterTable
ALTER TABLE "group_game" ADD COLUMN     "progressOverride" INTEGER;

-- AlterTable
ALTER TABLE "user_game" ADD COLUMN     "estimatedHours" INTEGER,
ADD COLUMN     "playtimeMinutes" INTEGER,
ADD COLUMN     "playtimeSyncedAt" TIMESTAMP(3);
