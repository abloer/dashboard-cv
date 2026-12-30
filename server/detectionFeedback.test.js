const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, describe, it } = require("node:test");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "detection-feedback-test-"));
const outputDir = path.join(root, "run-1");
const snapshotPath = path.join(outputDir, "event-0001.jpg");
const feedbackPath = path.join(root, "detection-feedback.json");
fs.mkdirSync(outputDir);
fs.writeFileSync(snapshotPath, "image");
fs.writeFileSync(
  path.join(outputDir, "summary.json"),
  JSON.stringify({
    events: [1, 2].map((n) => ({
      event_id: `event-000${n}`,
      track_id: 2,
      roi_id: "gate",
      start_time_seconds: 5.75,
      end_time_seconds: 8.75,
      max_confidence: 0.65,
      snapshot_path: n === 1 ? snapshotPath : "",
    })),
  })
);
fs.writeFileSync(
  path.join(root, "history.json"),
  JSON.stringify([
    {
      id: "run-1",
      analysisType: "no_helmet",
      mediaSourceId: "media-1",
      sourceName: "Gate",
      outputDir,
      stableDetectedTrackCount: 3,
      createdAt: "2026-07-20T00:00:00.000Z",
    },
  ])
);

Object.assign(process.env, {
  AUTH_REQUIRED: "true",
  AUTH_TOKEN_VIEWER: "viewer-token",
  AUTH_TOKEN_OPERATOR: "operator-token",
  AUTH_SESSION_SECRET: "test-session-secret",
  ARTIFACT_URL_SECRET: "test-artifact-secret",
  ANALYSIS_OUTPUT_ROOT: root,
  ANALYSIS_HISTORY_PATH: path.join(root, "history.json"),
  DETECTION_FEEDBACK_PATH: feedbackPath,
});

const { app } = require("./index");

describe("detection feedback API", () => {
  let server;
  let baseUrl;
  before(async () => {
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const call = async (method, url, body, token = "operator-token") => {
    const response = await fetch(`${baseUrl}${url}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  };
  const flag = (eventId, verdict, token) =>
    call("PUT", "/detection-feedback", { kind: "event", runId: "run-1", eventId, verdict }, token);

  it("lets viewers read but not write", async () => {
    assert.equal((await flag("event-0001", "false_positive", "viewer-token")).status, 403);
    const list = await call("GET", "/detection-feedback", null, "viewer-token");
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.items, []);
  });

  it("copies detector facts from the run and records the reviewer", async () => {
    const { status, body } = await flag("event-0001", "false_positive");
    assert.equal(status, 200);
    assert.equal(body.item.event.maxConfidence, 0.65);
    assert.equal(body.item.reviewedBy.role, "operator");
    assert.match(body.item.snapshotUrl, /analysis-output\/run-1\/event-0001\.jpg/);
  });

  it("replaces a verdict instead of duplicating it, and reports precision", async () => {
    await flag("event-0001", "confirmed");
    await flag("event-0002", "false_positive");
    const { body } = await call("GET", "/detection-feedback?runId=run-1");
    assert.equal(body.items.length, 2);
    assert.equal(body.stats.no_helmet.precision, 0.5);
  });

  it("records a corrected person count against the reported one", async () => {
    const { body } = await call("PUT", "/detection-feedback", {
      kind: "person_count",
      runId: "run-1",
      actualCount: 2,
    });
    assert.equal(body.item.reportedCount, 3);
    assert.equal(body.item.actualCount, 2);
    const list = await call("GET", "/detection-feedback");
    assert.equal(list.body.stats.no_helmet.countCorrections, 1);
  });

  it("rejects unknown runs, unknown events and invalid payloads", async () => {
    assert.equal((await flag("event-9999", "confirmed")).status, 404);
    assert.equal((await flag("event-0001", "maybe")).status, 400);
    const missingRun = { kind: "person_count", runId: "nope", actualCount: 1 };
    assert.equal((await call("PUT", "/detection-feedback", missingRun)).status, 404);
  });

  it("keeps feedback readable after its snapshot is cleaned up", async () => {
    fs.rmSync(snapshotPath);
    const { status, body } = await call("GET", "/detection-feedback");
    assert.equal(status, 200);
    assert.equal(body.items.find((item) => item.eventId === "event-0001").snapshotUrl, null);
  });

  it("withdraws feedback", async () => {
    const url = `/detection-feedback/${encodeURIComponent("run-1:event:event-0001")}`;
    assert.equal((await call("DELETE", url)).status, 200);
    assert.equal((await call("DELETE", url)).status, 404);
    assert.equal(JSON.parse(fs.readFileSync(feedbackPath, "utf8")).length, 2);
  });
});
