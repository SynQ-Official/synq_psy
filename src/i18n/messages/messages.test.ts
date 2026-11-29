import { describe, expect, it } from "vitest";
import { en } from "@/i18n/messages/en";
import { fr } from "@/i18n/messages/fr";
import type { Messages } from "@/i18n/translate";

// tsc guarantees both languages have the same keys; this guarantees they use the same {placeholders}.
function leaves(node: Messages | string, path = ""): Array<[string, string]> {
  if (typeof node === "string") return [[path, node]];
  return Object.entries(node).flatMap(([key, value]) => leaves(value as Messages | string, path ? `${path}.${key}` : key));
}
const vars = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

describe("dictionaries", () => {
  const frLeaves = new Map(leaves(fr));
  it.each(leaves(en))("%s uses the same placeholders in French", (path, text) => {
    expect(frLeaves.has(path)).toBe(true);
    expect(vars(frLeaves.get(path) ?? "")).toEqual(vars(text));
  });
  it("has no empty French string", () => {
    for (const [path, text] of frLeaves) expect(text.trim(), path).not.toBe("");
  });
});
