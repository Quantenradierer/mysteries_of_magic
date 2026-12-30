// While settlers are chosen, the map shows the land a town would work where they would go (or stand), and what it gives.
// The core reads the square; this asks for one square at a time, always the newest.
import type { TileInfoView } from "client-sdk";
import { mountSiteLand } from "ui";

/** The square the settlers would found on: where the player points or sends them, else where they stand. */
export interface Site {
  plane: number;
  x: number;
  y: number;
  /** The settlers stand here already, where the order itself says why it is refused, or a town does: only a possible town shows. */
  quiet: boolean;
}

interface SitePreview {
  show(site: Site | undefined): void;
  /** Whether the map tells of a site now. */
  shown(): boolean;
  dispose(): void;
}

const HOST_TOKENS = ["site-land"] as const;

export function mountSitePreview(map: HTMLElement, project: (x: number, y: number) => { x: number; y: number } | undefined, read: (site: Site) => Promise<TileInfoView | null>): SitePreview {
  const host = document.createElement("div");
  host.className = HOST_TOKENS[0];
  map.append(host);
  const land = mountSiteLand(host, project);
  let wanted: Site | undefined;
  let asking = false;
  let drawn = false;
  const draw = (info: TileInfoView | null): void => {
    drawn = info !== null;
    land.show(info);
  };
  const ask = async (): Promise<void> => {
    if (asking) return;
    asking = true;
    try {
      while (wanted) {
        const site = wanted;
        const info = await read(site).catch(() => null);
        if (wanted !== site) continue;
        draw(info?.explored && (info.can_found || !site.quiet) ? info : null);
        break;
      }
    } finally {
      asking = false;
    }
  };
  return {
    show(site) {
      wanted = site;
      if (site) void ask();
      else draw(null);
    },
    shown: () => drawn,
    dispose() {
      wanted = undefined;
      land.dispose();
      host.remove();
    },
  };
}
