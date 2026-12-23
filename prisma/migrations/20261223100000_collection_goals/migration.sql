-- CreateEnum
CREATE TYPE "GoalKind" AS ENUM ('CHAMPIONS_BIG5', 'FIFA_NATIONS', 'CLUB_SINCE_2000', 'CUSTOM');

-- CreateTable
CREATE TABLE "goals" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "GoalKind" NOT NULL,
    "clubId" TEXT,
    "title" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_slots" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "jerseyId" TEXT,
    "userJerseyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_slots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "goals_userId_idx" ON "goals"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "goals_userId_kind_clubId_key" ON "goals"("userId", "kind", "clubId");

-- CreateIndex
CREATE INDEX "goal_slots_goalId_position_idx" ON "goal_slots"("goalId", "position");

-- CreateIndex
CREATE INDEX "goal_slots_jerseyId_idx" ON "goal_slots"("jerseyId");

-- CreateIndex
CREATE INDEX "goal_slots_userJerseyId_idx" ON "goal_slots"("userJerseyId");

-- CreateIndex
CREATE UNIQUE INDEX "goal_slots_goalId_jerseyId_key" ON "goal_slots"("goalId", "jerseyId");

-- CreateIndex
CREATE UNIQUE INDEX "goal_slots_goalId_userJerseyId_key" ON "goal_slots"("goalId", "userJerseyId");

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_slots" ADD CONSTRAINT "goal_slots_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_slots" ADD CONSTRAINT "goal_slots_jerseyId_fkey" FOREIGN KEY ("jerseyId") REFERENCES "jerseys"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_slots" ADD CONSTRAINT "goal_slots_userJerseyId_fkey" FOREIGN KEY ("userJerseyId") REFERENCES "user_jerseys"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Écrit à la main : Prisma ne sait décrire ni un index partiel ni un CHECK.
-- Postgres traite NULL != NULL dans un index UNIQUE : goals_userId_kind_clubId_key ne bloque
-- pas deux objectifs Champions ou FIFA (clubId NULL) du même membre. NULLS NOT DISTINCT
-- (précédent 20260723100000) bloquerait aussi plusieurs objectifs libres : d'où l'index partiel.
CREATE UNIQUE INDEX "goals_userId_kind_predefined_key" ON "goals"("userId", "kind")
  WHERE "kind" IN ('CHAMPIONS_BIG5', 'FIFA_NATIONS');

-- clubId renseigné pour CLUB_SINCE_2000 seulement : garantit que l'index unique
-- (userId, kind, clubId) bloque deux fois le même club.
ALTER TABLE "goals" ADD CONSTRAINT "goals_clubId_matches_kind"
  CHECK (("kind" = 'CLUB_SINCE_2000') = ("clubId" IS NOT NULL));
