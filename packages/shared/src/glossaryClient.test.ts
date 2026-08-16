import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyGlossary, type Glossary } from "@atlantis/ruleset";
import { GLOSSARY_URL, loadGlossary, resetGlossaryCache } from "./glossaryClient";

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: () => Promise.resolve(body)
  } as unknown as Response;
}

const sample: Glossary = {
  ...emptyGlossary(),
  items: { GRAI: { tag: "GRAI", name: "grain", text: "A trade resource." } }
};

beforeEach(() => {
  resetGlossaryCache();
});

describe("loadGlossary", () => {
  it("fetches the glossary from its well-known URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(sample));
    const glossary = await loadGlossary(fetchImpl);

    expect(fetchImpl).toHaveBeenCalledWith(GLOSSARY_URL);
    expect(glossary).toEqual(sample);
  });

  it("fetches only once, however many times it is asked", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(sample));

    await loadGlossary(fetchImpl);
    await loadGlossary(fetchImpl);
    await loadGlossary(fetchImpl);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects on a non-OK response rather than caching an empty glossary", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(null, false, 404));

    await expect(loadGlossary(fetchImpl)).rejects.toThrow("404");
  });

  it("does not cache a failed fetch - the next call gets another try", async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(jsonResponse(sample));

    await expect(loadGlossary(fetchImpl)).rejects.toThrow("network down");
    const glossary = await loadGlossary(fetchImpl);

    expect(glossary).toEqual(sample);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("resetGlossaryCache forces the next call to fetch again", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(sample));

    await loadGlossary(fetchImpl);
    resetGlossaryCache();
    await loadGlossary(fetchImpl);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
