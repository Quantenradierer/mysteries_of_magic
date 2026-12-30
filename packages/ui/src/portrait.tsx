// A clean-room wizard portrait (T-828, docs/ui-visual-guide.md §0, §2): an original SVG bust drawn
// from the portrait index alone. Hue, headgear, beard and crest vary by index, so the 14 frames are
// distinguishable without a number on them. No traced or copied art. A skin with portraits of strangers
// (`wizard/stranger-<n>/portrait`) replaces the drawing.
import portraits from "./portraits.json";
import { SkinImage, strangerPortraitKey } from "./skin-image";

/** One portrait's look, from its index. */
export interface PortraitLook {
  hue: number;
  hat: "pointed" | "hood" | "crown";
  beard: boolean;
  crest: "circle" | "diamond" | "star" | "chevron" | "crescent";
}

/** The look of portrait `index`: pure and total, so any index gets a frame. */
export function portraitLook(index: number): PortraitLook {
  const n = Math.max(0, Math.floor(index));
  return {
    hue: (n * portraits.hueStep) % 360,
    hat: portraits.hats[n % portraits.hats.length] as PortraitLook["hat"],
    beard: n % portraits.beardEvery !== 0,
    crest: portraits.crests[n % portraits.crests.length] as PortraitLook["crest"],
  };
}

function Crest({ kind, fill }: { kind: PortraitLook["crest"]; fill: string }) {
  switch (kind) {
    case "circle":
      return <circle cx="32" cy="55" r="3.2" fill={fill} />;
    case "diamond":
      return <path d="M32 51.5 L35.5 55 L32 58.5 L28.5 55 Z" fill={fill} />;
    case "star":
      return <path d="M32 51.5 L33.3 54.2 L36.3 54.6 L34.1 56.6 L34.7 59.6 L32 58 L29.3 59.6 L29.9 56.6 L27.7 54.6 L30.7 54.2 Z" fill={fill} />;
    case "chevron":
      return <path d="M28 57 L32 52.5 L36 57 L33.6 57 L32 55.2 L30.4 57 Z" fill={fill} />;
    case "crescent":
      return <path d="M34.5 51.8 A4 4 0 1 0 34.5 58.6 A3.2 3.2 0 1 1 34.5 51.8 Z" fill={fill} />;
  }
}

const PORTRAIT_CLASS_TOKENS = ["wizard-portrait"] as const;

/** The portrait of a wizard known only by a number; decorative (the card's label names the wizard). */
export function PortraitFrame({ index, size = 64 }: { index: number; size?: number }) {
  return <SkinImage className={PORTRAIT_CLASS_TOKENS[0]} size={size} keys={[strangerPortraitKey(index)]} fallback={<DrawnPortrait index={index} size={size} />} />;
}

function DrawnPortrait({ index, size }: { index: number; size: number }) {
  const look = portraitLook(index);
  const robe = `hsl(${look.hue} 45% 32%)`;
  const robeLight = `hsl(${look.hue} 50% 46%)`;
  const sky = `hsl(${(look.hue + 40) % 360} 30% 18%)`;
  return (
    <svg className="wizard-portrait" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" fill={sky} />
      <circle className="wizard-portrait-aura" cx="32" cy="30" r="26" fill={`hsl(${(look.hue + 40) % 360} 35% 26%)`} />
      <circle className="wizard-portrait-glow" cx="32" cy="31" r="20" fill={`hsl(${look.hue} 65% 62% / 0.18)`} />
      <g className="wizard-portrait-bust">
        <path d="M8 64 C8 48 18 42 32 42 C46 42 56 48 56 64 Z" fill={robe} />
        <path d="M22 42 L32 56 L42 42 Z" fill={robeLight} />
        <Crest kind={look.crest} fill="#c89b3c" />
        {look.beard ? <path d="M23 33 C23 46 41 46 41 33 C37 38 27 38 23 33 Z" fill="#d8d2c4" /> : null}
        <ellipse cx="32" cy="30" rx="9" ry="10.5" fill="#d9b48f" />
        {look.beard ? <path d="M23.5 32 C26 41 38 41 40.5 32 C38 36 26 36 23.5 32 Z" fill="#d8d2c4" /> : null}
        <circle cx="28.3" cy="28.5" r="1.1" fill="#23170d" />
        <circle cx="35.7" cy="28.5" r="1.1" fill="#23170d" />
        {look.hat === "pointed" ? (
          <>
            <path d="M20 24 L32 3 L44 24 C38 21 26 21 20 24 Z" fill={robe} />
            <path d="M18 25 C26 21 38 21 46 25 L46 27 C38 24 26 24 18 27 Z" fill={robeLight} />
          </>
        ) : null}
        {look.hat === "hood" ? <path d="M21 32 C19 12 45 12 43 32 C41 22 23 22 21 32 Z" fill={robe} /> : null}
        {look.hat === "crown" ? (
          <path d="M22 22 L24 12 L28 18 L32 10 L36 18 L40 12 L42 22 Z" fill="#c89b3c" stroke="#85611f" strokeWidth="1" />
        ) : null}
      </g>
    </svg>
  );
}
