/**
 * Reads a game's glossary text (a full report's "Skill reports:" / "Item reports:" /
 * "Object reports:" appendix, or a GM's own data dump in the same shape) and writes
 * `config/public/glossary.json`.
 *
 *   pnpm --filter @atlantis/ruleset glossary -- --source path/to/game_data.txt
 *
 * The source is always a local file - unlike `cli.ts`'s rules and data pages, nothing at
 * atlantis-pbem.com serves this text; a player collects it from their own reports. `--source` may
 * still be a URL for a GM who publishes theirs somewhere, since `load` here is the same either way.
 */

import { readFile, rename, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { argv, exit, pid } from "node:process";
import { pathToFileURL } from "node:url";
import { parseGlossaryText } from "./glossaryData";

const DEFAULT_OUTPUT = new URL("../../../config/public/glossary.json", import.meta.url);
const REPOSITORY_ROOT = new URL("../../../", import.meta.url);

function readArgument(name: string): string | undefined {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) {
    return undefined;
  }
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error(`--${name} needs a value`);
  }
  return value;
}

/** Identical to `cli.ts`'s own `load` - kept separate rather than shared across two CLIs that
 *  otherwise touch nothing of each other's, so neither has to import a module it does not need. */
async function load(location: string): Promise<string> {
  if (/^https?:\/\//i.test(location)) {
    const response = await fetch(location);
    if (!response.ok) {
      throw new Error(`${location} returned ${response.status} ${response.statusText}`);
    }
    return response.text();
  }
  return readFile(isAbsolute(location) ? location : new URL(location, REPOSITORY_ROOT), "utf8");
}

async function main(): Promise<void> {
  const source = readArgument("source");
  const output = readArgument("out");

  if (!source) {
    throw new Error(
      "usage: glossary --source <path|url> [--out <path>]\n" +
        "Point --source at a game's Skill/Item/Object reports text."
    );
  }

  const raw = await load(source);
  const glossary = parseGlossaryText(raw);

  const skillCount = Object.keys(glossary.skills).length;
  const itemCount = Object.keys(glossary.items).length;
  const objectCount = Object.keys(glossary.objects).length;
  if (skillCount === 0 && itemCount === 0 && objectCount === 0) {
    // Same posture as `cli.ts`'s "nothing unless every required value was read": a glossary that
    // parsed nothing is far more likely a wrong source file than a game that truly has none.
    throw new Error(
      `${source} produced an empty glossary - no "Skill reports:", "Item reports:" or ` +
        '"Object reports:" section was recognised. Is this the right file?'
    );
  }

  const target = output ? pathToFileURL(resolve(output)) : DEFAULT_OUTPUT;
  const temporary = new URL(`${target.pathname.split("/").pop()}.${pid}.tmp`, target);
  await writeFile(temporary, `${JSON.stringify(glossary, null, 2)}\n`, "utf8");
  await rename(temporary, target);

  console.log(`wrote ${target.pathname}`);
  console.log(`  skills: ${skillCount}, items: ${itemCount}, objects: ${objectCount}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  exit(1);
});
