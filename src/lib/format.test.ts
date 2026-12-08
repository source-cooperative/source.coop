import { exactBytes, exactCount, exactDate, formatCount, formatDate, formatRelative, formatRelativeTime, formatUrl } from "./format";

describe("formatRelative", () => {
  const now = Date.parse("2026-10-21T12:00:00Z");
  it("reads days, then months, then years", () => {
    expect(formatRelative("2026-10-18T12:00:00Z", now)).toMatch(/3 days ago/);
    expect(formatRelative("2026-10-20T12:00:00Z", now)).toMatch(/yesterday/);
    expect(formatRelative("2026-05-21T12:00:00Z", now)).toMatch(/5 months ago/);
    expect(formatRelative("2024-10-21T12:00:00Z", now)).toMatch(/2 years ago/);
  });
});

describe("formatUrl", () => {
  it("drops the scheme, a leading www, and a trailing slash", () => {
    expect(formatUrl("https://cholmes.org")).toBe("cholmes.org");
    expect(formatUrl("http://www.cholmes.org/")).toBe("cholmes.org");
    expect(formatUrl("cholmes.org")).toBe("cholmes.org");
    expect(formatUrl("https://example.com/path/")).toBe("example.com/path");
  });

  it("leaves a URL that already fits alone", () => {
    expect(formatUrl("https://example.com/a/b/c")).toBe("example.com/a/b/c");
    // Exactly at the budget still counts as fitting.
    const exact = "a".repeat(30) + ".io";
    expect(formatUrl(exact, exact.length)).toBe(exact);
  });

  it("keeps the host and as many whole trailing segments as fit", () => {
    expect(
      formatUrl("https://github.com/source-cooperative/source.coop/tree/main")
    ).toBe("github.com/…/tree/main");
    expect(
      formatUrl("https://example.com/a/bbbbbbbbbbbbbbbbbbbbbbbbbb/c")
    ).toBe("example.com/…/c");
  });

  it("cuts inside the last segment when no boundary fits", () => {
    expect(formatUrl("https://www.linkedin.com/in/some-very-long-handle")).toBe(
      "linkedin.com/…e-very-long-handle"
    );
  });

  it("keeps a query and a hash, which are what distinguish the link", () => {
    expect(formatUrl("https://example.com/a/b/verylongpage?ref=x#top", 24)).toBe(
      "example.com/…e?ref=x#top"
    );
  });

  it("tail-cuts a host that busts the budget on its own", () => {
    const host = "a-really-quite-long-hostname.example.com";
    const expected = host.slice(0, 31) + "…";
    expect(formatUrl(host)).toBe(expected);
    // The path is irrelevant once the host alone does not fit.
    expect(formatUrl(`https://${host}/some/path`)).toBe(expected);
  });

  it("passes a non-ASCII host through", () => {
    expect(formatUrl("https://例え.jp/ページ")).toBe("例え.jp/ページ");
  });

  it("never exceeds the budget, whatever the shape of the URL", () => {
    const urls = [
      "https://cholmes.org",
      "https://www.linkedin.com/in/some-very-long-handle",
      "https://github.com/source-cooperative/source.coop/tree/main",
      "https://a-really-quite-long-hostname.example.com/x/y/z",
      "https://example.com/one-single-extremely-long-path-segment",
    ];
    for (const max of [12, 20, 32, 60]) {
      for (const url of urls) {
        expect(formatUrl(url, max).length).toBeLessThanOrEqual(max);
      }
    }
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2024-06-15T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it.each([
    [ago(30_000), "30 seconds ago"],
    [ago(5 * 60_000), "5 minutes ago"],
    [ago(3 * 3600_000), "3 hours ago"],
    [ago(2 * 24 * 3600_000), "2 days ago"],
    [ago(21 * 24 * 3600_000), "3 weeks ago"],
    [ago(400 * 24 * 3600_000), "last year"],
  ])("%s -> %s", (date, expected) => {
    expect(formatRelativeTime(date, now)).toBe(expected);
  });

  it("returns empty string for an unparseable date", () => {
    expect(formatRelativeTime("not a date", now)).toBe("");
  });
});

describe("formatDate", () => {
  it("renders the medium date style, in UTC unless asked for local", () => {
    expect(formatDate("2026-03-11T23:30:00Z")).toBe("Mar 11, 2026");
    expect(formatDate("2026-03-11")).toBe("Mar 11, 2026");
    expect(formatDate("2026-03-11T12:00:00Z", true)).toBe(
      new Date("2026-03-11T12:00:00Z").toLocaleDateString(undefined, { dateStyle: "medium" })
    );
  });
});

describe("exact values", () => {
  it("spells out the raw value", () => {
    expect(exactBytes(2_410_123_456)).toBe("2,410,123,456 bytes");
    expect(exactCount(28_986)).toBe("28,986");
    expect(exactDate("2026-12-04T21:08:24.123Z")).toBe("2026-12-04 21:08:24 UTC");
  });

  it("gives an unparseable date no tip instead of throwing", () => {
    expect(exactDate("not a date")).toBe("");
  });
});

describe("formatCount", () => {
  it("keeps three digits and at most one decimal", () => {
    expect(formatCount(8)).toBe("8");
    expect(formatCount(12_847)).toBe("12.8K");
    expect(formatCount(346_000)).toBe("346K");
    expect(formatCount(1_234_567)).toBe("1.2M");
  });

  it("rounds a sampled estimate to a whole count first", () => {
    expect(formatCount(7.6)).toBe("8");
  });
});
