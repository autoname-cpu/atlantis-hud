import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseGlossaryText, type Glossary } from "./glossaryData";

const read = (relative: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${relative}`, import.meta.url)), "utf8");

const SOURCE_TXT = read("tests/fixtures/ruleset/neworigins-glossary.txt");
const COMMITTED = JSON.parse(read("config/public/glossary.json")) as Glossary;

const REGENERATE =
  "pnpm --filter @atlantis/ruleset glossary -- " +
  "--source tests/fixtures/ruleset/neworigins-glossary.txt";

/**
 * The shell will serve `config/public/glossary.json` the same way it already serves
 * `ruleset.json`, so this file is a contract exactly like that one - see `committed.test.ts`. It
 * holds the committed file equal to what `glossaryCli.ts` writes from the committed source text.
 * A hand edit, or a parser change nobody regenerated after, fails here.
 */
describe("the committed glossary", () => {
  it("is exactly what parseGlossaryText produces from the committed source text", () => {
    const built = parseGlossaryText(SOURCE_TXT);
    expect(
      built,
      `config/public/glossary.json is not the parser's output; regenerate it with:\n  ${REGENERATE}`
    ).toEqual(COMMITTED);
  });
});
