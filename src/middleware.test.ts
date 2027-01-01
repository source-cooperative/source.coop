/**
 * The ?tab=analytics → /-/analytics rewrite is invisible indirection whose
 * failure mode is a silently dead ANALYTICS tab — pin its behavior.
 */
import { NextRequest } from "next/server";
import {
  handleCaseRedirect,
  config,
  middleware,
  handleProductAnalyticsTab,
  handleSignIn,
  restoreOryCookies,
} from "./middleware";

const mockOry = jest.fn();
jest.mock("@ory/nextjs/middleware", () => ({
  createOryMiddleware:
    () =>
    (...args: unknown[]) =>
      mockOry(...args),
}));

const rewriteTarget = (url: string): string | null =>
  handleProductAnalyticsTab(new NextRequest(url))?.headers.get(
    "x-middleware-rewrite",
  ) ?? null;

it("rewrites the product analytics tab URL to the internal route", () => {
  expect(rewriteTarget("https://source.coop/acct/prod?tab=analytics")).toBe(
    "https://source.coop/acct/prod/-/analytics",
  );
});

it("preserves other query params and drops tab", () => {
  expect(
    rewriteTarget("https://source.coop/acct/prod?tab=analytics&window=7"),
  ).toBe("https://source.coop/acct/prod/-/analytics?window=7");
});

it("ignores non-matching requests", () => {
  // No tab param / wrong value
  expect(rewriteTarget("https://source.coop/acct/prod")).toBeNull();
  expect(rewriteTarget("https://source.coop/acct/prod?tab=other")).toBeNull();
  // Not a two-segment product path
  expect(rewriteTarget("https://source.coop/acct?tab=analytics")).toBeNull();
  expect(
    rewriteTarget("https://source.coop/acct/prod/file.txt?tab=analytics"),
  ).toBeNull();
  // Two-segment top-level app routes are not products
  expect(
    rewriteTarget("https://source.coop/admin/analytics?tab=analytics"),
  ).toBeNull();
  expect(
    rewriteTarget("https://source.coop/products/new?tab=analytics"),
  ).toBeNull();
});

describe("restoreOryCookies", () => {
  it("decodes the padding Next.js encodes in a server action redirect", () => {
    expect(
      restoreOryCookies("theme=dark; ory_session_abc=MTcx_a-b%3D%3D; x=a%3Db"),
    ).toBe("theme=dark; ory_session_abc=MTcx_a-b==; x=a%3Db");
    expect(restoreOryCookies("ory_kratos_session=YQ%3D")).toBe(
      "ory_kratos_session=YQ=",
    );
  });

  it("leaves an unencoded header alone", () => {
    expect(restoreOryCookies("ory_session_abc=MTcx==; x=a%3Db")).toBeNull();
    expect(restoreOryCookies(null)).toBeNull();
  });
});

describe("handleCaseRedirect", () => {
  const redirectTo = (url: string, method = "GET") => {
    const res = handleCaseRedirect(new NextRequest(url, { method }));
    return res && res.status + " " + res.headers.get("location");
  };

  it("lowercases the account", () => {
    expect(redirectTo("https://source.coop/ALukach")).toBe(
      "308 https://source.coop/alukach",
    );
  });

  it("lowercases the account and product but not the object path", () => {
    expect(redirectTo("https://source.coop/Acme/Data/Dir/File.TIF?x=1")).toBe(
      "308 https://source.coop/acme/data/Dir/File.TIF?x=1",
    );
  });

  it("leaves lowercase paths alone", () => {
    expect(redirectTo("https://source.coop/acme/data/File.TIF")).toBeNull();
  });

  it("leaves the second segment of non-account routes alone", () => {
    expect(redirectTo("https://source.coop/products/Foo")).toBeNull();
    expect(redirectTo("https://source.coop/Admin/Foo")).toBe(
      "308 https://source.coop/admin/Foo",
    );
  });

  it("only redirects GET and HEAD", () => {
    expect(redirectTo("https://source.coop/ALukach", "POST")).toBeNull();
  });
});

describe("handleSignIn", () => {
  const target = (path: string, init?: { method?: string; cookie?: string }) => {
    const location = handleSignIn(
      new NextRequest(`https://source.coop${path}`, {
        method: init?.method,
        headers: init?.cookie ? { cookie: init.cookie } : {},
      }),
    )?.headers.get("location");
    return location ? new URL(location) : null;
  };

  it.each([
    "/edit",
    "/edit/account/acme/profile",
    "/edit/product/acme/rivers/details",
    "/admin",
    "/admin/user-lookup?q=someone%20else&page=2",
    "/products/new?owner=acme",
    "/acme/organization/new",
  ])("sends %s to sign in and back", (path) => {
    const url = target(path)!;
    expect(url.pathname).toBe("/self-service/login/browser");
    expect(url.searchParams.get("return_to")).toBe(`https://source.coop${path}`);
  });

  it("leaves public pages alone", () => {
    for (const path of ["/", "/products", "/acme", "/acme/rivers", "/editor", "/administration/rivers", "/acme/rivers/edit"]) {
      expect(target(path)).toBeNull();
    }
  });

  it("leaves someone with a session cookie, and form posts, to the page", () => {
    for (const cookie of ["ory_session_abc=x", "a=b; ory_kratos_session=x"]) {
      expect(target("/edit", { cookie })).toBeNull();
    }
    expect(target("/edit", { method: "POST" })).toBeNull();
    expect(target("/edit", { cookie: "theme=dark" })).not.toBeNull();
  });
});

describe("middleware matcher", () => {
  const matches = (path: string) =>
    new RegExp(`^${config.matcher[0]}$`).test(path);

  it("skips public assets with mixed-case names", () => {
    expect(matches("/img/ringsIcon.svg")).toBe(false);
    expect(matches("/logo/logolockup-light.svg")).toBe(false);
    expect(matches("/manifest.webmanifest")).toBe(false);
  });

  it("still runs for accounts whose id starts with an excluded prefix", () => {
    expect(matches("/imgur/Data")).toBe(true);
  });
});

describe("Ory path handoff", () => {
  const handedToOry = async (path: string) => {
    mockOry.mockClear();
    await middleware(new NextRequest(`https://source.coop${path}`));
    return mockOry.mock.calls.length > 0;
  };

  it("hands Ory's own paths to Ory", async () => {
    expect(await handedToOry("/ui/login")).toBe(true);
    expect(await handedToOry("/self-service/login/browser")).toBe(true);
  });

  it("leaves accounts whose id merely starts with an Ory prefix to the app", async () => {
    expect(await handedToOry("/uit-cofud")).toBe(false);
    expect(await handedToOry("/uiuc/data")).toBe(false);
  });
});
