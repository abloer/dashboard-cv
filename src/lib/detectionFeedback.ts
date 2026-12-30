import type { components } from "@/lib/apiContract";
import { analysisServerBaseUrl, apiFetch } from "@/lib/noHelmetAnalysis";

export type DetectionFeedback = components["schemas"]["DetectionFeedback"];
export type DetectionFeedbackStats = components["schemas"]["DetectionFeedbackStats"];
export type DetectionFeedbackMutation = components["schemas"]["DetectionFeedbackMutation"];

export interface DetectionFeedbackList {
  items: DetectionFeedback[];
  stats: Record<string, DetectionFeedbackStats>;
}

const endpoint = `${analysisServerBaseUrl}/detection-feedback`;

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.message || "Request failed.");
  }
  return payload as T;
}

export async function getDetectionFeedback(runId?: string): Promise<DetectionFeedbackList> {
  const query = runId ? `?runId=${encodeURIComponent(runId)}` : "";
  return parseResponse<DetectionFeedbackList>(await apiFetch(`${endpoint}${query}`));
}

export async function saveDetectionFeedback(payload: DetectionFeedbackMutation): Promise<void> {
  await parseResponse(
    await apiFetch(endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function removeDetectionFeedback(id: string): Promise<void> {
  await parseResponse(await apiFetch(`${endpoint}/${encodeURIComponent(id)}`, { method: "DELETE" }));
}
