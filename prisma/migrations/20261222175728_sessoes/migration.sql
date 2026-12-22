-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('AGENDADA', 'REALIZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "Rsvp" AS ENUM ('VOU', 'TALVEZ', 'NAO_VOU');

-- CreateTable
CREATE TABLE "game_session" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "groupGameId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER,
    "status" "SessionStatus" NOT NULL DEFAULT 'AGENDADA',
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "game_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_attendance" (
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rsvp" "Rsvp",
    "attended" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "session_attendance_pkey" PRIMARY KEY ("sessionId","userId")
);

-- CreateIndex
CREATE INDEX "game_session_groupId_startsAt_idx" ON "game_session"("groupId", "startsAt");

-- CreateIndex
CREATE INDEX "game_session_groupGameId_startsAt_idx" ON "game_session"("groupGameId", "startsAt");

-- CreateIndex
CREATE INDEX "session_attendance_userId_idx" ON "session_attendance"("userId");

-- AddForeignKey
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_groupGameId_fkey" FOREIGN KEY ("groupGameId") REFERENCES "group_game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_attendance" ADD CONSTRAINT "session_attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "game_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_attendance" ADD CONSTRAINT "session_attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
