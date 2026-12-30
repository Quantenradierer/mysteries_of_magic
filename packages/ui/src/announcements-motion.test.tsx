// T-830c (LP-08): the announcement and sequence art animates only when spell animations are on.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnouncementOverlayView, SequenceOverlayView, motionAllowed } from "./announcements";

describe("T-830c: animation classes and motion-off", () => {
  const ret = { t: "sequence", kind: "return", wizard: 1 } as never;
  const summon = { t: "announcement", kind: "summon", wizard: 1, spell: "x", portraitKey: "p" } as never;

  it("marks the vortex, summoning ring and gold frame when motion is on", () => {
    const seq = renderToStaticMarkup(<SequenceOverlayView item={ret} onSkip={() => {}} />);
    expect(seq).toContain('data-motion="on"');
    expect(seq).toContain("anim-vortex");
    expect(renderToStaticMarkup(<AnnouncementOverlayView item={summon} onSkip={() => {}} />)).toContain("anim-vortex");
  });

  it("renders the static frame (data-motion off) when disabled", () => {
    expect(renderToStaticMarkup(<SequenceOverlayView item={ret} onSkip={() => {}} motion={false} />)).toContain('data-motion="off"');
    expect(renderToStaticMarkup(<AnnouncementOverlayView item={summon} onSkip={() => {}} motion={false} />)).toContain('data-motion="off"');
    expect(motionAllowed(false)).toBe(false);
    expect(motionAllowed(true)).toBe(true);
  });
});
