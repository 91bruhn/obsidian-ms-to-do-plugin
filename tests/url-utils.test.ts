import { describe, expect, it } from "vitest";
import { extractUrls, getUrlKey, isSingleUrl } from "../src/url-utils";

describe("url utilities", () => {
  it("extracts all distinct URLs of a text", () => {
    expect(extractUrls("Siehe https://a.de/x, (https://b.de/y_(z)) und www.c.de. Nochmal https://a.de/x/")).toEqual([
      "https://a.de/x",
      "https://b.de/y_(z)",
      "https://www.c.de"
    ]);
    expect(extractUrls("mail@www.example.com und https:// und nichts")).toEqual([]);
  });

  it("recognizes URLs in Markdown", () => {
    expect(extractUrls("- [https://a.de/x](https://a.de/x)\n- <https://b.de>\n- [C](https://c.de/1)")).toEqual([
      "https://a.de/x",
      "https://b.de",
      "https://c.de/1"
    ]);
  });

  it("detects titles that consist of a single URL", () => {
    expect(isSingleUrl(" https://a.de/x ")).toBe(true);
    expect(isSingleUrl("www.a.de")).toBe(true);
    expect(isSingleUrl("Lesen https://a.de/x")).toBe(false);
    expect(isSingleUrl("https://a.de https://b.de")).toBe(false);
  });

  it("compares URLs without host casing and trailing slash", () => {
    expect(getUrlKey("https://Example.com/Pfad/")).toBe(getUrlKey("https://example.com/Pfad"));
    expect(getUrlKey("https://example.com/Pfad")).not.toBe(getUrlKey("https://example.com/pfad"));
  });
});
