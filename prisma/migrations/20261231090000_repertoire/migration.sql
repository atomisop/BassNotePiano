-- CreateTable
CREATE TABLE "RepertoireItem" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "learnedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepertoireItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RepertoireItem_studentId_learnedOn_idx" ON "RepertoireItem"("studentId", "learnedOn");

-- AddForeignKey
ALTER TABLE "RepertoireItem" ADD CONSTRAINT "RepertoireItem_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepertoireItem" ADD CONSTRAINT "RepertoireItem_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
