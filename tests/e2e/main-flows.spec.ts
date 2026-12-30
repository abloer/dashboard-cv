import { expect, test } from "@playwright/test";
import { installApiFixtures } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await installApiFixtures(page);
});

test("Media Sources renders and supports add/edit source with fixture API", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Media Sources" })).toBeVisible();
  await expect(page.getByText("Gate Upload Fixture")).toBeVisible();

  await page.getByRole("button", { name: "Add Source" }).click();
  await expect(page.getByRole("heading", { name: "Add New Source" })).toBeVisible();
  await page.getByLabel("Nama source").fill("Camera Fixture");
  await page.getByLabel("Lokasi").fill("Workshop");
  await page.getByRole("combobox").filter({ hasText: "Upload Video" }).click();
  await page.getByRole("option", { name: "Camera Stream" }).click();
  await page.getByLabel("Sumber").fill("rtsp://camera.fixture/live");
  await page.getByLabel("Catatan operasional").fill("Created by Playwright smoke test");
  await page.getByRole("button", { name: "Create Source" }).click();

  await expect(page.getByText("Camera Fixture")).toBeVisible();

  const row = page.getByRole("row").filter({ hasText: "Camera Fixture" });
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Edit source" }).click();
  await expect(page.getByRole("heading", { name: "Edit Source" })).toBeVisible();
  await page.getByLabel("Nama source").fill("Camera Fixture Updated");
  await page.getByRole("button", { name: "Save Changes" }).click();

  await expect(page.getByText("Camera Fixture Updated")).toBeVisible();
});

test("Run Analysis renders initial source-required state", async ({ page }) => {
  await page.goto("/run-analysis");

  await expect(page.getByRole("heading", { name: "Run Analysis" })).toBeVisible();
  await expect(page.getByText("Source Tidak Ditemukan")).toBeVisible();
  await expect(page.getByRole("link", { name: "Kembali ke Media Sources" })).toBeVisible();
});

test("Models renders registry dashboard with fixture API", async ({ page }) => {
  await page.goto("/models");

  await expect(page.getByRole("heading", { name: "Models", exact: true })).toBeVisible();
  await expect(page.getByText("Workflow Models")).toBeVisible();
  await expect(page.getByText("0 model aktif saat ini siap dipakai modul operasional.")).toBeVisible();
});

test("Output Data renders dashboard with fixture API", async ({ page }) => {
  await page.goto("/output-data");

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Total Sources")).toBeVisible();
  await expect(page.getByText("Ringkasan hasil analisis dari seluruh source")).toBeVisible();
});

test("Login page renders the access token form", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Masuk ke Dashboard" })).toBeVisible();
  await expect(page.getByLabel("Access token")).toBeVisible();
  await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
});

test("Login success redirects to the dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Access token").fill("fixture-operator-token");
  await page.getByRole("button", { name: "Masuk" }).click();

  // Session exchange is mocked ok by the fixture catch-all → app root renders.
  await expect(page.getByRole("heading", { name: "Media Sources" })).toBeVisible();
});

test("Operator flags a false detection and corrects the person count", async ({ page }) => {
  const run = {
    id: "run-1", analysisType: "no_helmet", mediaSourceId: "source-upload-1",
    sourceName: "Gate Upload Fixture", location: "Gate 1", createdAt: "2026-07-20T00:00:00.000Z",
    outputDir: "/runs/run-1", eventCount: 1, violatorCount: 1, stableDetectedTrackCount: 3,
    rawDetectedTrackCount: 5, durationSeconds: 35, analyzedFrameCount: 140, fps: 20,
    snapshotCount: 0, firstEventSeconds: 5, lastEventSeconds: 8, totalViolationDurationSeconds: 3,
    narrative: "Fixture run.",
    events: [{
      event_id: "event-0001", track_id: 2, roi_id: "gate", start_time_seconds: 5,
      end_time_seconds: 8, max_confidence: 0.65, snapshot_path: "", snapshotUrl: null,
    }],
  };
  const source = {
    mediaSourceId: "source-upload-1", name: "Gate Upload Fixture", location: "Gate 1",
    type: "upload", status: "active", runCount: 1, totalEvents: 1, totalViolators: 1,
    latestRunAt: run.createdAt,
  };
  let items: Record<string, unknown>[] = [];

  await page.route("http://127.0.0.1:8081/dashboard-summary", (route) =>
    route.fulfill({ json: { ok: true, summary: { sourceSummaries: [source], recentRuns: [] } } })
  );
  await page.route("**/dashboard-summary/source/*/latest-analysis", (route) =>
    route.fulfill({ json: { ok: true, source: {}, latestAnalysisSummary: run } })
  );
  await page.route(/127\.0\.0\.1:8081\/detection-feedback/, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      const body = request.postDataJSON();
      const item = {
        ...body, id: `${body.runId}:${body.kind}`, analysisType: run.analysisType,
        sourceName: run.sourceName, reportedCount: 3, reviewedBy: { role: "operator", subject: "t" },
        updatedAt: run.createdAt, snapshotUrl: null, event: { trackId: 2, maxConfidence: 0.65 },
      };
      items = [item, ...items.filter((existing) => existing.id !== item.id)];
    } else if (request.method() === "DELETE") {
      const id = decodeURIComponent(new URL(request.url()).pathname.split("/").pop() ?? "");
      items = items.filter((existing) => existing.id !== id);
    }
    await route.fulfill({
      json: {
        ok: true, items,
        stats: { no_helmet: { falsePositive: 1, confirmed: 0, precision: 0, countCorrections: 1 } },
      },
    });
  });

  await page.goto("/output-data");
  await page.getByRole("button", { name: "Lihat Summary" }).click();

  const flag = page.getByRole("button", { name: "Salah deteksi" });
  await flag.click();
  await expect(flag).toHaveAttribute("aria-pressed", "true");
  await flag.click();
  await expect(flag).toHaveAttribute("aria-pressed", "false");
  await flag.click();
  await expect(flag).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Koreksi jumlah" }).click();
  await page.getByLabel("Jumlah orang sebenarnya").fill("2");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Menurut operator: 2")).toBeVisible();
  await page.screenshot({ path: "test-results/feedback-dialog.png" });

  await page.goto("/detection-review");
  await expect(page.getByText("Sistem 3, sebenarnya 2")).toBeVisible();
  await expect(page.getByText("event-0001, track 2, confidence 0.65")).toBeVisible();
  await page.screenshot({ path: "test-results/feedback-review.png" });
});
