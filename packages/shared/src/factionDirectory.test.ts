import { aReportRegion, aReportUnit } from "@atlantis/core-client";
import type { DeclaredAttitudes } from "@atlantis/core-client";
import { describe, expect, it } from "vitest";
import {
  ATTITUDES,
  buildFactionDirectory,
  DEFAULT_ATTITUDE_ID,
  normaliseAttitude,
  sortFactionDirectory,
  type FactionDirectoryEntry
} from "./factionDirectory";

describe("normaliseAttitude", () => {
  it("recognises every attitude regardless of case", () => {
    expect(normaliseAttitude("hostile")).toBe("Hostile");
    expect(normaliseAttitude("ALLY")).toBe("Ally");
    expect(normaliseAttitude("Friendly")).toBe("Friendly");
  });

  it("trims surrounding whitespace", () => {
    expect(normaliseAttitude("  Neutral  ")).toBe("Neutral");
  });

  it("is null for a word this build does not recognise", () => {
    expect(normaliseAttitude("Cordial")).toBeNull();
  });
});

describe("buildFactionDirectory", () => {
  const attitudes: DeclaredAttitudes = {
    defaultAttitude: "Neutral",
    levels: [
      { attitude: "Hostile", factions: [{ id: "2", name: "Creatures" }] },
      { attitude: "Friendly", factions: [{ id: "23", name: "The Elf" }] }
    ]
  };

  it("lists a faction from the Declared Attitudes block with its own attitude", () => {
    const directory = buildFactionDirectory(attitudes, []);
    expect(directory).toContainEqual({ id: "2", name: "Creatures", attitude: "Hostile" });
    expect(directory).toContainEqual({ id: "23", name: "The Elf", attitude: "Friendly" });
  });

  it("catches a faction only seen in a region's units, at the default attitude", () => {
    const region = aReportRegion({
      units: [aReportUnit({ own: false, factionId: "95", factionName: "Borg TNG" })]
    });
    const directory = buildFactionDirectory(attitudes, [region]);
    expect(directory).toContainEqual({ id: "95", name: "Borg TNG", attitude: "Neutral" });
  });

  it("falls back to Neutral when the report gives no default attitude at all", () => {
    const region = aReportRegion({
      units: [aReportUnit({ own: false, factionId: "95", factionName: "Borg TNG" })]
    });
    const directory = buildFactionDirectory(null, [region]);
    expect(directory).toContainEqual({ id: "95", name: "Borg TNG", attitude: "Neutral" });
  });

  it("excludes the faction's own units", () => {
    const region = aReportRegion({ units: [aReportUnit({ own: true, factionId: "74" })] });
    const directory = buildFactionDirectory(attitudes, [region]);
    expect(directory.find((entry) => entry.id === "74")).toBeUndefined();
  });

  it("never lists the same faction twice for units seen in two regions", () => {
    const unit = aReportUnit({ own: false, factionId: "95", factionName: "Borg TNG" });
    const directory = buildFactionDirectory(attitudes, [
      aReportRegion({ units: [unit] }),
      aReportRegion({ units: [unit] })
    ]);
    expect(directory.filter((entry) => entry.id === "95")).toHaveLength(1);
  });

  it("excludes a unit whose faction is concealed entirely - it has no id to list under", () => {
    const region = aReportRegion({ units: [aReportUnit({ own: false, factionId: null })] });
    const directory = buildFactionDirectory(null, [region]);
    expect(directory.filter((entry) => entry.id !== DEFAULT_ATTITUDE_ID)).toEqual([]);
  });

  it("always carries the default attitude as its own first entry", () => {
    const directory = buildFactionDirectory(attitudes, []);
    expect(directory[0]).toEqual({
      id: DEFAULT_ATTITUDE_ID,
      name: "Default (unlisted factions, and anyone unidentified)",
      attitude: "Neutral"
    });
  });

  it("reads the default entry's own attitude from the report's own default", () => {
    const withDefault: DeclaredAttitudes = { ...attitudes, defaultAttitude: "Unfriendly" };
    const directory = buildFactionDirectory(withDefault, []);
    expect(directory[0].attitude).toBe("Unfriendly");
  });

  it("a queued draft attitude overrides the report's own declared one", () => {
    const draft = new Map([["23", "Hostile"]]);
    const directory = buildFactionDirectory(attitudes, [], draft);
    expect(directory).toContainEqual({ id: "23", name: "The Elf", attitude: "Hostile" });
  });

  it("a queued default override changes both the default row and the fallback for an undeclared faction", () => {
    const region = aReportRegion({
      units: [aReportUnit({ own: false, factionId: "95", factionName: "Borg TNG" })]
    });
    const draft = new Map([[DEFAULT_ATTITUDE_ID, "Unfriendly"]]);
    const directory = buildFactionDirectory(attitudes, [region], draft);
    expect(directory).toContainEqual({ id: "95", name: "Borg TNG", attitude: "Unfriendly" });
    expect(directory[0].attitude).toBe("Unfriendly");
  });

  it("lists a faction named only in a draft DECLARE, met nowhere else yet", () => {
    const draft = new Map([["501", "Ally"]]);
    const directory = buildFactionDirectory(null, [], draft);
    expect(directory).toContainEqual({ id: "501", name: "501", attitude: "Ally" });
  });
});

describe("sortFactionDirectory", () => {
  const entries: FactionDirectoryEntry[] = [
    { id: "23", name: "The Elf", attitude: "Friendly" },
    { id: "2", name: "Creatures", attitude: "Hostile" },
    { id: "95", name: "Borg TNG", attitude: "Neutral" }
  ];

  it("sorts by name", () => {
    expect(sortFactionDirectory(entries, "name").map((e) => e.name)).toEqual([
      "Borg TNG",
      "Creatures",
      "The Elf"
    ]);
  });

  it("sorts by id, numerically rather than lexically", () => {
    const withDoubleDigit = [...entries, { id: "10", name: "Zzz", attitude: "Neutral" as const }];
    expect(sortFactionDirectory(withDoubleDigit, "id").map((e) => e.id)).toEqual([
      "2",
      "10",
      "23",
      "95"
    ]);
  });

  it("sorts by attitude, worst to best", () => {
    expect(sortFactionDirectory(entries, "attitude").map((e) => e.attitude)).toEqual([
      "Hostile",
      "Neutral",
      "Friendly"
    ]);
  });

  it("breaks a tie by name", () => {
    const tied: FactionDirectoryEntry[] = [
      { id: "9", name: "Zebras", attitude: "Neutral" },
      { id: "1", name: "Apples", attitude: "Neutral" }
    ];
    expect(sortFactionDirectory(tied, "attitude").map((e) => e.name)).toEqual([
      "Apples",
      "Zebras"
    ]);
  });

  it("does not mutate the array it was given", () => {
    const original = [...entries];
    sortFactionDirectory(entries, "name");
    expect(entries).toEqual(original);
  });

  it("sorts the default entry by its own attitude like any other row", () => {
    const withDefault = [
      ...entries,
      { id: DEFAULT_ATTITUDE_ID, name: "Default", attitude: "Ally" as const }
    ];
    const sorted = sortFactionDirectory(withDefault, "attitude");
    expect(sorted.at(-1)?.id).toBe(DEFAULT_ATTITUDE_ID);
  });

  it("puts the default entry last when sorting by id, since its id is not a number", () => {
    const withDefault = [
      ...entries,
      { id: DEFAULT_ATTITUDE_ID, name: "Default", attitude: "Neutral" as const }
    ];
    const sorted = sortFactionDirectory(withDefault, "id");
    expect(sorted.at(-1)?.id).toBe(DEFAULT_ATTITUDE_ID);
  });

  it("still sorts the default entry by name when that is the chosen column", () => {
    const withDefault: FactionDirectoryEntry[] = [
      { id: DEFAULT_ATTITUDE_ID, name: "Aaa default", attitude: "Neutral" },
      { id: "9", name: "Zzz", attitude: "Neutral" }
    ];
    expect(sortFactionDirectory(withDefault, "name").map((e) => e.name)).toEqual([
      "Aaa default",
      "Zzz"
    ]);
  });
});

describe("ATTITUDES", () => {
  it("is the ruleset's own five, worst to best", () => {
    expect(ATTITUDES).toEqual(["Hostile", "Unfriendly", "Neutral", "Friendly", "Ally"]);
  });
});
