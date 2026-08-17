import { aReportRegion, aReportUnit } from "@atlantis/core-client";
import type { DeclaredAttitudes } from "@atlantis/core-client";
import { describe, expect, it } from "vitest";
import {
  ATTITUDES,
  buildFactionDirectory,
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

  it("adds one Unknown entry for a unit whose faction is concealed entirely", () => {
    const region = aReportRegion({ units: [aReportUnit({ own: false, factionId: null })] });
    const directory = buildFactionDirectory(null, [region]);
    expect(directory).toEqual([{ id: "−", name: "Unknown (concealed)", attitude: null }]);
  });

  it("adds only one Unknown entry no matter how many concealed units are seen", () => {
    const region = aReportRegion({
      units: [
        aReportUnit({ own: false, factionId: null }),
        aReportUnit({ own: false, factionId: null })
      ]
    });
    expect(buildFactionDirectory(null, [region])).toHaveLength(1);
  });

  it("does not add an Unknown entry when nothing is concealed", () => {
    const directory = buildFactionDirectory(null, []);
    expect(directory.find((entry) => entry.attitude === null)).toBeUndefined();
  });

  it("a queued draft attitude overrides the report's own declared one", () => {
    const draft = new Map([["23", "Hostile"]]);
    const directory = buildFactionDirectory(attitudes, [], draft);
    expect(directory).toContainEqual({ id: "23", name: "The Elf", attitude: "Hostile" });
  });

  it("a queued default override changes the fallback for an undeclared faction", () => {
    const region = aReportRegion({
      units: [aReportUnit({ own: false, factionId: "95", factionName: "Borg TNG" })]
    });
    const draft = new Map([["default", "Unfriendly"]]);
    const directory = buildFactionDirectory(attitudes, [region], draft);
    expect(directory).toContainEqual({ id: "95", name: "Borg TNG", attitude: "Unfriendly" });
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

  it("puts the unclassifiable Unknown entry last when sorting by attitude", () => {
    const withUnknown = [...entries, { id: "−", name: "Unknown (concealed)", attitude: null }];
    const sorted = sortFactionDirectory(withUnknown, "attitude");
    expect(sorted.at(-1)).toEqual({ id: "−", name: "Unknown (concealed)", attitude: null });
  });

  it("puts the Unknown entry last when sorting by id too, since it has no number", () => {
    const withUnknown = [...entries, { id: "−", name: "Unknown (concealed)", attitude: null }];
    const sorted = sortFactionDirectory(withUnknown, "id");
    expect(sorted.at(-1)?.id).toBe("−");
  });

  it("still sorts an Unknown entry by name when that is the chosen column", () => {
    const withUnknown: FactionDirectoryEntry[] = [
      { id: "−", name: "Aaa unknown", attitude: null },
      { id: "9", name: "Zzz", attitude: "Neutral" }
    ];
    expect(sortFactionDirectory(withUnknown, "name").map((e) => e.name)).toEqual([
      "Aaa unknown",
      "Zzz"
    ]);
  });
});

describe("ATTITUDES", () => {
  it("is the ruleset's own five, worst to best", () => {
    expect(ATTITUDES).toEqual(["Hostile", "Unfriendly", "Neutral", "Friendly", "Ally"]);
  });
});
