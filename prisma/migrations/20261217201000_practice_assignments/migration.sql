-- CreateTable
CREATE TABLE "PracticeAssignment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "teacherId" TEXT,
    "exerciseId" TEXT NOT NULL,
    "instruction" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "response" TEXT,
    "attemptId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "feedback" TEXT,

    CONSTRAINT "PracticeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PracticeAssignment_studentId_createdAt_idx" ON "PracticeAssignment"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeAssignment_submittedAt_reviewedAt_idx" ON "PracticeAssignment"("submittedAt", "reviewedAt");

-- CreateIndex
CREATE INDEX "PracticeAssignment_teacherId_createdAt_idx" ON "PracticeAssignment"("teacherId", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeAssignment_attemptId_idx" ON "PracticeAssignment"("attemptId");

-- AddForeignKey
ALTER TABLE "PracticeAssignment" ADD CONSTRAINT "PracticeAssignment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeAssignment" ADD CONSTRAINT "PracticeAssignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeAssignment" ADD CONSTRAINT "PracticeAssignment_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "PianoPracticeAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;
