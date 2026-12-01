import { eq, lt, sql  } from "drizzle-orm";
import { db } from "../db/index.js";
import { stagePhotos, rejectedSubmissions } from "../db/schema.js";
import { s3Service } from "../services/s3Service.js";

export const photoRepository = {
  async findStagePhotoById(id: string): Promise<typeof stagePhotos.$inferSelect | null> {
    const res = await db.select().from(stagePhotos).where(eq(stagePhotos.id, id));
    return res[0] || null;
  },

  async findStagePhotoByStageId(stageId: string): Promise<typeof stagePhotos.$inferSelect | null> {
    const res = await db.select().from(stagePhotos).where(eq(stagePhotos.stageId, stageId));
    return res[0] || null;
  },

  async deleteExpiredPhotos(now: Date = new Date()): Promise<number> {
    const res = await db.delete(stagePhotos).where(lt(stagePhotos.expiresAt, now)).returning();
    if (s3Service.isConfigured()) {
      await Promise.allSettled(
        res.filter((r) => r.s3Key).map((r) => s3Service.deletePhoto(r.s3Key!))
      );
    }
    return res.length;
  },

  async findRejectedPhoto(rejectedSubmissionId: string): Promise<{ data: Buffer | null; s3Key: string | null; mime: string | null } | null> {
    const res = await db
      .select({
        data: rejectedSubmissions.photoData,
        s3Key: rejectedSubmissions.photoS3Key,
        mime: rejectedSubmissions.photoMime,
      })
      .from(rejectedSubmissions)
      .where(eq(rejectedSubmissions.id, rejectedSubmissionId));

    if (!res[0]) return null;
    return res[0];
  },

    /** Reset expiry of every photo of a task to (upload time + N days). */
  async setExpiryForTask(taskId: string, days: number): Promise<void> {
    await db.execute(sql`
      UPDATE stage_photos
      SET expires_at = created_at + make_interval(days => ${days}::int)
      WHERE stage_id IN (SELECT id FROM task_stages WHERE task_id = ${taskId})
    `);
  },
};
