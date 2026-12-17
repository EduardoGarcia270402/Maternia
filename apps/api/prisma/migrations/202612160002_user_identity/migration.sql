ALTER TABLE "User" ADD COLUMN "nationalId" TEXT;
CREATE UNIQUE INDEX "User_nationalId_key" ON "User"("nationalId");
