-- CreateIndex
CREATE INDEX "AuditLog_targetId_idx" ON "AuditLog"("targetId");

-- CreateIndex
CREATE INDEX "AssistantEscalation_userId_idx" ON "AssistantEscalation"("userId");

-- CreateIndex
CREATE INDEX "ClassBooking_discordChannelId_idx" ON "ClassBooking"("discordChannelId");

-- CreateIndex
CREATE INDEX "SupportMessage_identifier_idx" ON "SupportMessage"("identifier");

-- CreateIndex
CREATE INDEX "JobRun_ranAt_idx" ON "JobRun"("ranAt");
