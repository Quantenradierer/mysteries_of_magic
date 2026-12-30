// Command line: `pnpm assets build <skin>`.
import { build } from "./build.ts";
import { checkSkin } from "./check.ts";

const USAGE = "usage: pnpm assets build <skin> | pnpm assets check <skin> [--update]";

async function main(argv: string[]): Promise<number> {
  const [cmd, skin, ...flags] = argv;
  if (cmd === "check" && skin) {
    const r = await checkSkin(skin, flags.includes("--update"));
    for (const p of r.problems) console.error(`[${p.check}] ${p.where}: ${p.message}`);
    if (r.problems.length > 0) {
      console.error(`${r.problems.length} problem(s) in ${r.sprites} sprites`);
      return 1;
    }
    console.log(`${r.sprites} sprites ok${r.updated ? ", lockfile updated" : ""}`);
    return 0;
  }
  if (cmd === "build" && skin) {
    const r = await build(skin);
    console.log(`built ${r.sprites.length} sprites, ${r.files} files into ${r.dir}`);
    return 0;
  }
  console.error(USAGE);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
