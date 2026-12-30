const express = require("express");
const { z } = require("zod");

const noteSchema = z.string().trim().max(500).optional().default("");

const detectionFeedbackSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("event"),
    runId: z.string().trim().min(1),
    eventId: z.string().trim().min(1),
    verdict: z.enum(["false_positive", "confirmed"]),
    note: noteSchema,
  }),
  z.object({
    kind: z.literal("person_count"),
    runId: z.string().trim().min(1),
    actualCount: z.number().int().min(0).max(1000),
    note: noteSchema,
  }),
]);

const buildFeedbackStats = (items) => {
  const byAnalysisType = {};
  for (const item of items) {
    const stats = (byAnalysisType[item.analysisType] ||= {
      falsePositive: 0,
      confirmed: 0,
      precision: null,
      countCorrections: 0,
    });
    if (item.kind === "person_count") {
      if (item.actualCount !== item.reportedCount) {
        stats.countCorrections += 1;
      }
    } else if (item.verdict === "false_positive") {
      stats.falsePositive += 1;
    } else {
      stats.confirmed += 1;
    }
  }
  for (const stats of Object.values(byAnalysisType)) {
    const reviewed = stats.falsePositive + stats.confirmed;
    stats.precision = reviewed > 0 ? stats.confirmed / reviewed : null;
  }
  return byAnalysisType;
};

const createDetectionFeedbackBoundary = ({
  logger,
  now = () => new Date().toISOString(),
  readAnalysisHistory,
  readRunSummary,
  repository,
  snapshotUrlFor,
}) => {
  const router = express.Router();

  const withSnapshotUrl = (req, item) => {
    let snapshotUrl = null;
    if (item.event?.snapshotPath) {
      try {
        snapshotUrl = snapshotUrlFor(req, item.event.snapshotPath);
      } catch (_error) {
        // Retention cleanup may have removed the image; the verdict still stands.
      }
    }
    return { ...item, snapshotUrl };
  };

  router.get("/detection-feedback", (req, res) => {
    const items = repository.list();
    const runId = typeof req.query?.runId === "string" ? req.query.runId : null;
    const selected = runId ? items.filter((item) => item.runId === runId) : items;
    return res.json({
      ok: true,
      items: selected.map((item) => withSnapshotUrl(req, item)),
      stats: buildFeedbackStats(selected),
    });
  });

  router.put("/detection-feedback", (req, res) => {
    const parsed = detectionFeedbackSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid detection feedback payload.",
        errors: parsed.error.flatten(),
      });
    }
    const input = parsed.data;

    const run = readAnalysisHistory().find((item) => item.id === input.runId);
    if (!run) {
      return res.status(404).json({ ok: false, message: "Analysis run not found." });
    }

    // Detector facts are copied from the server-side run, never from the client,
    // so the record stays usable for tuning after the run's artifacts are cleaned up.
    const base = {
      kind: input.kind,
      runId: run.id,
      analysisType: run.analysisType,
      mediaSourceId: run.mediaSourceId || null,
      sourceName: run.sourceName || "",
      runCreatedAt: run.createdAt || null,
      note: input.note,
      reviewedBy: {
        role: req.auth?.role || "unknown",
        subject: req.auth?.subject || req.auth?.sub || "unknown",
      },
      updatedAt: now(),
    };

    let entry;
    if (input.kind === "event") {
      const summary = readRunSummary(req, run.outputDir, { analysisType: run.analysisType });
      const event = summary?.events?.find((item) => item.event_id === input.eventId);
      if (!event) {
        return res.status(404).json({ ok: false, message: "Detection event not found." });
      }
      entry = {
        ...base,
        id: `${run.id}:event:${event.event_id}`,
        eventId: event.event_id,
        verdict: input.verdict,
        event: {
          trackId: event.track_id ?? null,
          roiId: event.roi_id ?? null,
          startTimeSeconds: Number(event.start_time_seconds || 0),
          endTimeSeconds: Number(event.end_time_seconds || 0),
          maxConfidence: Number(event.max_confidence || 0),
          snapshotPath: event.snapshot_path || null,
        },
      };
    } else {
      entry = {
        ...base,
        id: `${run.id}:person_count`,
        reportedCount: Number(run.stableDetectedTrackCount || 0),
        actualCount: input.actualCount,
      };
    }

    const item = repository.upsert(entry);
    logger.info("detection_feedback_saved", {
      feedbackId: item.id,
      kind: item.kind,
      verdict: item.verdict || null,
      role: item.reviewedBy.role,
    });
    return res.json({ ok: true, item: withSnapshotUrl(req, item) });
  });

  router.delete("/detection-feedback/:id", (req, res) => {
    if (!repository.remove(req.params.id)) {
      return res.status(404).json({ ok: false, message: "Detection feedback not found." });
    }
    logger.info("detection_feedback_removed", { feedbackId: req.params.id });
    return res.json({ ok: true });
  });

  return { router };
};

module.exports = { buildFeedbackStats, createDetectionFeedbackBoundary };
