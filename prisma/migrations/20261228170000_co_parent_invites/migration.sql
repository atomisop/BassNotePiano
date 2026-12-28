-- CreateEnum
CREATE TYPE "CoParentInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateTable
CREATE TABLE "CoParentInvite" (
    "id" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "status" "CoParentInviteStatus" NOT NULL DEFAULT 'PENDING',
    "acceptedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "CoParentInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoParentInvite_email_status_idx" ON "CoParentInvite"("email", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CoParentInvite_parentId_email_key" ON "CoParentInvite"("parentId", "email");

-- AddForeignKey
ALTER TABLE "CoParentInvite" ADD CONSTRAINT "CoParentInvite_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoParentInvite" ADD CONSTRAINT "CoParentInvite_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
