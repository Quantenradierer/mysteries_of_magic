// Test helper: markup without the purely visual pieces (line icons, strong numbers, key caps), so an
// assertion can name a whole label ("Gold: 120 (+15 per turn)") as the player reads it.
const ICON = /<svg class="icon"[^>]*>.*?<\/svg>/g;
const EMPHASIS = /<span class="(?:stat-num|stat-note|key-hint)">([^<]*)<\/span>/g;
const BARE_SPAN = /<span>([^<]*)<\/span>/g;

export function plainMarkup(html: string): string {
  return html.replace(ICON, "").replace(EMPHASIS, "$1").replace(BARE_SPAN, "$1");
}
