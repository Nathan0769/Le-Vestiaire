-- CreateTable
CREATE TABLE "year_recaps" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "data_version" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "jersey_count" INTEGER NOT NULL,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "year_recaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recap_shares" (
    "id" TEXT NOT NULL,
    "recap_id" TEXT NOT NULL,
    "show_username" BOOLEAN NOT NULL,
    "show_value" BOOLEAN NOT NULL,
    "show_player" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "recap_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "year_recap_summaries" (
    "year" INTEGER NOT NULL,
    "public_data" JSONB NOT NULL,
    "internal" JSONB NOT NULL,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "year_recap_summaries_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "year_recap_runs" (
    "year" INTEGER NOT NULL,
    "rehearsed_at" TIMESTAMP(3),
    "rehearsal_commit" TEXT,
    "rehearsal" JSONB,
    "approved_at" TIMESTAMP(3),
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "status" TEXT,
    "result" JSONB,

    CONSTRAINT "year_recap_runs_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE INDEX "year_recaps_year_kind_idx" ON "year_recaps"("year", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "year_recaps_user_id_year_key" ON "year_recaps"("user_id", "year");

-- CreateIndex
CREATE UNIQUE INDEX "recap_shares_recap_id_key" ON "recap_shares"("recap_id");

-- AddForeignKey
ALTER TABLE "year_recaps" ADD CONSTRAINT "year_recaps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recap_shares" ADD CONSTRAINT "recap_shares_recap_id_fkey" FOREIGN KEY ("recap_id") REFERENCES "year_recaps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

