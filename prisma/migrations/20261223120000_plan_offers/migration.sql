-- CreateEnum
CREATE TYPE "PlanOfferKind" AS ENUM ('SOLO', 'PARENT', 'GROUP');

-- CreateEnum
CREATE TYPE "PlanOfferStatus" AS ENUM ('OPEN', 'ACCEPTED', 'CANCELED');

-- CreateTable
CREATE TABLE "PlanOffer" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "kind" "PlanOfferKind" NOT NULL,
    "term" "PaymentPlanTerm" NOT NULL,
    "details" JSONB NOT NULL,
    "quotedFirstPaymentCents" INTEGER NOT NULL,
    "note" TEXT,
    "status" "PlanOfferStatus" NOT NULL DEFAULT 'OPEN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "acceptedById" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "termsAcceptedAt" TIMESTAMP(3),
    "paymentId" TEXT,
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanOffer_tokenHash_key" ON "PlanOffer"("tokenHash");

-- CreateIndex
CREATE INDEX "PlanOffer_email_status_idx" ON "PlanOffer"("email", "status");

-- CreateIndex
CREATE INDEX "PlanOffer_createdAt_idx" ON "PlanOffer"("createdAt");

-- AddForeignKey
ALTER TABLE "PlanOffer" ADD CONSTRAINT "PlanOffer_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanOffer" ADD CONSTRAINT "PlanOffer_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

