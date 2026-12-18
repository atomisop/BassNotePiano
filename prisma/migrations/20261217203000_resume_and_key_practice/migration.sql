-- The position is separate from a student's explicit lesson completion.
ALTER TABLE "LessonProgress" ADD COLUMN "position" INTEGER,
ADD COLUMN "positionAt" TIMESTAMP(3);

CREATE TABLE "ScaleKeyPractice" (
    "userId" TEXT NOT NULL,
    "scaleGroupId" TEXT NOT NULL,
    "instrument" "PrimaryInstrument" NOT NULL,
    "key" TEXT NOT NULL,
    "practicedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleKeyPractice_pkey" PRIMARY KEY ("userId","scaleGroupId","instrument","key")
);

CREATE INDEX "ScaleKeyPractice_scaleGroupId_idx" ON "ScaleKeyPractice"("scaleGroupId");

ALTER TABLE "ScaleKeyPractice" ADD CONSTRAINT "ScaleKeyPractice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ScaleKeyPractice" ADD CONSTRAINT "ScaleKeyPractice_scaleGroupId_fkey" FOREIGN KEY ("scaleGroupId") REFERENCES "ScaleGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
