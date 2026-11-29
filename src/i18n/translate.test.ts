import { describe, expect, it } from "vitest";
import { translate } from "@/i18n/translate";
import { localeFromAcceptLanguage, resolveDir } from "@/i18n/config";

const messages = { a: { b: "Hello {name}" }, alerts: { one: "{count} alert", other: "{count} alerts", zero: "No alerts" } } as const;

describe("translate", () => {
  it("resolves dotted keys and fills variables", () => {
    expect(translate(messages, "en", "a.b", { name: "Dr Ali" })).toBe("Hello Dr Ali");
    expect(translate(messages, "en", "a.b")).toBe("Hello {name}");
  });
  it("picks the plural form for the locale", () => {
    expect(translate(messages, "en", "alerts", { count: 0 })).toBe("No alerts");
    expect(translate(messages, "en", "alerts", { count: 1 })).toBe("1 alert");
    expect(translate(messages, "en", "alerts", { count: 3 })).toBe("3 alerts");
    // French treats 1 (and 0 without a zero form) as singular.
    expect(translate({ x: { one: "{count} alerte", other: "{count} alertes" } }, "fr", "x", { count: 0 })).toBe("0 alerte");
  });
  it("falls back to the key for an unknown path", () => {
    expect(translate(messages, "en", "a.missing")).toBe("a.missing");
  });
});

describe("locale config", () => {
  it("reads the browser language", () => {
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.8")).toBe("fr");
    expect(localeFromAcceptLanguage("ar-AE,ar;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage(null)).toBe("en");
  });
  it("honours the dev direction override outside production", () => {
    expect(resolveDir("fr", "rtl")).toBe("rtl");
    expect(resolveDir("en", "bogus")).toBe("ltr");
  });
});
