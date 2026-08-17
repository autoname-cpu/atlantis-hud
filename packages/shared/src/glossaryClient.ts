/**
 * Fetches `/glossary.json` and caches it, the way `rulesets.ts` names where the ruleset itself
 * comes from - but fetched directly by this package rather than handed to the Rust core, because
 * the glossary is prose for a player to read, not a number the core computes anything from. The
 * two files are served from the same directory and built by the same package (`@atlantis/ruleset`)
 * but travel to the app by different roads.
 */

import {
  emptyGlossary,
  highestSkillLevel,
  skillAt,
  skillPrerequisites,
  skillUpTo,
  type Glossary,
  type ItemGlossaryEntry,
  type ObjectGlossaryEntry,
  type SkillGlossaryEntry,
  type SkillPrerequisite
} from "@atlantis/ruleset";

export const GLOSSARY_URL = "/glossary.json";

let cached: Promise<Glossary> | null = null;

/**
 * Loads the glossary once and remembers it for the rest of the session - the same posture the
 * report parser takes with the ruleset itself: fetched at most once, since the file cannot change
 * under a running app. A failed fetch is not cached, so a flaky connection gets another try the
 * next time something asks, rather than an empty glossary for the rest of the session.
 */
export async function loadGlossary(fetchImpl: typeof fetch = fetch): Promise<Glossary> {
  if (!cached) {
    cached = fetchImpl(GLOSSARY_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`${GLOSSARY_URL} returned ${response.status}`);
        }
        return response.json() as Promise<Glossary>;
      })
      .catch((error: unknown) => {
        cached = null;
        throw error;
      });
  }
  return cached;
}

/** For tests, and for a game reload that might be served a rebuilt glossary. */
export function resetGlossaryCache(): void {
  cached = null;
}

export {
  emptyGlossary,
  highestSkillLevel,
  skillAt,
  skillPrerequisites,
  skillUpTo,
  type Glossary,
  type ItemGlossaryEntry,
  type ObjectGlossaryEntry,
  type SkillGlossaryEntry,
  type SkillPrerequisite
};
