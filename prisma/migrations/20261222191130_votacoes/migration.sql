-- CreateEnum
CREATE TYPE "ProposalKind" AS ENUM ('REMOVER', 'DROPAR');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('ABERTA', 'APROVADA', 'REJEITADA', 'EXPIRADA');

-- CreateTable
CREATE TABLE "interest_vote" (
    "groupGameId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interest_vote_pkey" PRIMARY KEY ("groupGameId","userId")
);

-- CreateTable
CREATE TABLE "game_proposal" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "groupGameId" TEXT NOT NULL,
    "kind" "ProposalKind" NOT NULL,
    "reason" TEXT,
    "status" "ProposalStatus" NOT NULL DEFAULT 'ABERTA',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "game_proposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_vote" (
    "proposalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inFavor" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposal_vote_pkey" PRIMARY KEY ("proposalId","userId")
);

-- CreateIndex
CREATE INDEX "interest_vote_userId_idx" ON "interest_vote"("userId");

-- CreateIndex
CREATE INDEX "game_proposal_groupGameId_status_idx" ON "game_proposal"("groupGameId", "status");

-- CreateIndex
CREATE INDEX "game_proposal_groupId_status_idx" ON "game_proposal"("groupId", "status");

-- CreateIndex
CREATE INDEX "proposal_vote_userId_idx" ON "proposal_vote"("userId");

-- AddForeignKey
ALTER TABLE "interest_vote" ADD CONSTRAINT "interest_vote_groupGameId_fkey" FOREIGN KEY ("groupGameId") REFERENCES "group_game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interest_vote" ADD CONSTRAINT "interest_vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_proposal" ADD CONSTRAINT "game_proposal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_proposal" ADD CONSTRAINT "game_proposal_groupGameId_fkey" FOREIGN KEY ("groupGameId") REFERENCES "group_game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_proposal" ADD CONSTRAINT "game_proposal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_vote" ADD CONSTRAINT "proposal_vote_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "game_proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_vote" ADD CONSTRAINT "proposal_vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
