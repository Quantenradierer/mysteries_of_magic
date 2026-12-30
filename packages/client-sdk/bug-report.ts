// Client helper for submitting bug reports with the current play state to `mysteries-server`.

export const BugReportMode = {
  local: "local",
  online: "online",
} as const;

export interface BugReportRequest {
  description: string;
  state?: Uint8Array;
  gameId?: number;
  metadata?: Record<string, unknown>;
}

export interface BugReportResponse {
  id: string;
  has_state: boolean;
}

export class BugReportError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "BugReportError";
  }
}

export function encodeBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export async function submitBugReport(
  serverUrl: string,
  report: BugReportRequest,
  fetcher: typeof fetch = fetch,
): Promise<BugReportResponse> {
  const base = serverUrl.replace(/\/+$/, "");
  const payload = {
    description: report.description,
    state_base64: report.state ? encodeBase64(report.state) : undefined,
    game_id: report.gameId,
    metadata: report.metadata,
  };
  const res = await fetcher(`${base}/bug-reports`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new BugReportError(res.status, text || `HTTP ${res.status}`);
  }
  return (await res.json()) as BugReportResponse;
}
