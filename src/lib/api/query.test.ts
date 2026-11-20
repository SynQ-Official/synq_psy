import { describe, expect, it } from "vitest";
import { queryString } from "@/lib/api/query";

describe("queryString", () => {
  it("returns an empty string when there is nothing to send", () => {
    expect(queryString()).toBe("");
    expect(queryString({})).toBe("");
  });

  it("drops undefined, null and empty values but keeps 0 and false", () => {
    expect(queryString({ page: 0, active: false, search: "", status: undefined, role: null })).toBe("?page=0&active=false");
  });

  it("encodes values so user input cannot add parameters", () => {
    expect(queryString({ search: "a&role=ALL b" })).toBe("?search=a%26role%3DALL+b");
  });
});
