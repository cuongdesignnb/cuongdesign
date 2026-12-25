-- Additive only: valid article views, stored per post per day (Asia/Ho_Chi_Minh).
CREATE TABLE "PostViewDaily" (
    "postId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PostViewDaily_pkey" PRIMARY KEY ("postId","date")
);

-- Short-lived de-duplication keys. "visitorHash" is a hash of a random cookie id, never an IP.
CREATE TABLE "PostViewVisit" (
    "postId" TEXT NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "countedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PostViewVisit_pkey" PRIMARY KEY ("postId","visitorHash")
);

CREATE INDEX "PostViewDaily_date_idx" ON "PostViewDaily"("date");

CREATE INDEX "PostViewVisit_countedAt_idx" ON "PostViewVisit"("countedAt");

ALTER TABLE "PostViewDaily" ADD CONSTRAINT "PostViewDaily_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PostViewVisit" ADD CONSTRAINT "PostViewVisit_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
