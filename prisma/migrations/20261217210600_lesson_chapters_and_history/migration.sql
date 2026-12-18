-- Only a title and a position belong to a chapter. The lesson file stays private.
ALTER TABLE "Lesson" ADD COLUMN "chapters" JSONB NOT NULL DEFAULT '[]';

CREATE INDEX "PianoPracticeAttempt_userId_createdAt_idx" ON "PianoPracticeAttempt"("userId", "createdAt");
