import { describe, expect, it } from "vitest";
import { homeRoute } from "@/features/auth/lib/home-route";
import { isHiddenFor, NAV_GROUPS, SECTION_KEYS } from "@/components/layout/nav";
import { en } from "@/i18n/messages/en";
import { fr } from "@/i18n/messages/fr";

describe("homeRoute", () => {
  it("sends clinicians to the overview and coordinators to sessions", () => {
    expect(homeRoute("PSYCHIATRIST")).toBe("/dashboard/overview");
    expect(homeRoute("NURSE")).toBe("/dashboard/overview");
    expect(homeRoute("CARE_COORDINATOR")).toBe("/dashboard/sessions");
    expect(homeRoute(undefined)).toBe("/dashboard/overview");
  });

  it("never lands a role on a page hidden from it", () => {
    for (const role of ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE", "CARE_COORDINATOR"] as const) {
      expect(isHiddenFor(role, homeRoute(role))).toBe(false);
    }
  });
});

describe("navigation", () => {
  it("maps every sidebar section to its nav key for the breadcrumb", () => {
    for (const item of NAV_GROUPS.flatMap((g) => g.items)) expect(SECTION_KEYS[item.path.split("/")[2]]).toBe(item.key);
    expect(SECTION_KEYS.settings).toBe("settings");
  });

  it("has a non-empty label in every language for every nav item and group", () => {
    for (const dict of [en, fr]) {
      for (const g of NAV_GROUPS) {
        expect(dict.nav.groups[g.key]).toBeTruthy();
        for (const item of g.items) expect(dict.nav.items[item.key]).toBeTruthy();
      }
    }
  });
});
