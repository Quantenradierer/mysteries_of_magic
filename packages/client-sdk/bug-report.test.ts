import { describe, expect, it } from "vitest";
import { BugReportError, encodeBase64, submitBugReport } from "./bug-report";

describe("bug-report", () => {
  it("encodes bytes to base64 and posts JSON to /bug-reports", async () => {
    const state = new Uint8Array([84, 69, 83, 84]); // "TEST"
    expect(encodeBase64(state)).toBe("VEVTVA==");

    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ id: "bug-123", has_state: true }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const reply = await submitBugReport(
      "http://127.0.0.1:8080/",
      {
        description: "Spell fizzled unexpectedly",
        state,
        gameId: 7,
        metadata: { mode: "local" },
      },
      fetcher,
    );

    expect(reply).toEqual({ id: "bug-123", has_state: true });
    expect(capturedUrl).toBe("http://127.0.0.1:8080/bug-reports");
    expect(capturedInit?.method).toBe("POST");
    const parsed = JSON.parse(String(capturedInit?.body));
    expect(parsed).toEqual({
      description: "Spell fizzled unexpectedly",
      state_base64: "VEVTVA==",
      game_id: 7,
      metadata: { mode: "local" },
    });
  });

  it("throws BugReportError on non-OK responses", async () => {
    const fetcher = (async () =>
      new Response("bug report description must not be empty", { status: 400 })) as typeof fetch;

    await expect(
      submitBugReport("http://127.0.0.1:8080", { description: "" }, fetcher),
    ).rejects.toThrow(BugReportError);
  });
});
