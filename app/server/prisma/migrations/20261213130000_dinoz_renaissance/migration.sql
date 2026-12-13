ALTER TABLE "User"
    ADD COLUMN "renaissanceCount" INTEGER NOT NULL DEFAULT 0
        CHECK ("renaissanceCount" >= 0);

ALTER TABLE "Dinoz"
    ADD COLUMN "renaissanceAuthorizedFor" UUID;
