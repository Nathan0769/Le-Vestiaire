-- Précision libre du lieu d'achat (« Autre »), spec docs/specs/2026-12-22-achete-chez.md
ALTER TABLE "user_jerseys" ADD COLUMN     "purchaseSourceDetail" TEXT;
