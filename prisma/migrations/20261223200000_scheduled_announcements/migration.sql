-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN     "emailOnPublish" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "startsAt" TIMESTAMP(3);
