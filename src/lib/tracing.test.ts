import { jest } from "@jest/globals";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { S3StorageClient } from "@/lib/storage/s3";
import {
  inSpan,
  recordUpstreamTrace,
  reportFailure,
  routeOf,
  tagRequest,
  traceHeaders,
  traceparent,
} from "./tracing";

jest.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: jest.fn() }));

const TRACE ="0af7651916cd43dd8448eb211c80319c";
const SPAN = "b7ad6b7169203331";

const setAttribute = jest.fn();
function withSpan(traceId = TRACE) {
  (getCloudflareContext as jest.Mock).mockReturnValue({
    ctx: {
      tracing: {
        getActiveSpan: () => ({
          spanContext: () => ({ traceId, spanId: SPAN }),
          setAttribute,
        }),
      },
    },
  });
}

beforeEach(() => setAttribute.mockClear());

describe("traceparent", () => {
  it("names the invocation's trace, unsampled", () => {
    withSpan();
    expect(traceparent()).toBe(`00-${TRACE}-${SPAN}-00`);
    expect(traceHeaders()).toEqual({ traceparent: `00-${TRACE}-${SPAN}-00` });
  });

  it("is absent when observability is off or there is no Worker", () => {
    withSpan("0".repeat(32));
    expect(traceparent()).toBeUndefined();
    (getCloudflareContext as jest.Mock).mockImplementation(() => {
      throw new Error("no context");
    });
    expect(traceHeaders()).toEqual({});
  });
});

describe("recordUpstreamTrace", () => {
  const request = (traceparent?: string) =>
    new Request("https://source.coop/api/v1/products", {
      headers: traceparent ? { traceparent } : {},
    });

  it("records a well-formed caller's trace ID", () => {
    withSpan();
    recordUpstreamTrace(request(`00-${TRACE}-${SPAN}-01`));
    expect(setAttribute).toHaveBeenCalledWith("upstream.trace_id", TRACE);
  });

  it.each([undefined, "garbage", `00-${"0".repeat(32)}-${SPAN}-01`, `00-${TRACE}-${SPAN}`])(
    "records nothing for %s",
    (header) => {
      withSpan();
      recordUpstreamTrace(request(header));
      expect(setAttribute).not.toHaveBeenCalled();
    }
  );
});

describe("route tagging and failures", () => {
  const calls: string[] = [];
  const span = {
    spanContext: () => ({ traceId: TRACE, spanId: SPAN }),
    setAttribute: (k: string, v: string) => calls.push(`attr ${k}=${v}`),
    setStatus: (s: { code: string; message?: string }) =>
      calls.push(`status ${s.code} ${s.message}`),
    recordException: (e: Error) => calls.push(`exception ${e.message}`),
    updateName: (n: string) => calls.push(`name ${n}`),
  };
  beforeEach(() => {
    calls.length = 0;
    (getCloudflareContext as jest.Mock).mockReturnValue({
      ctx: {
        tracing: {
          getActiveSpan: () => span,
          enterSpan: (_name: string, fn: (s: typeof span) => unknown) => fn(span),
        },
      },
    });
  });

  it("names the span after the route and skips empty ids", () => {
    tagRequest("GET /[a]", { "account.id": "acme", "product.id": undefined });
    expect(calls).toEqual(["name GET /[a]", "attr account.id=acme"]);
  });

  it("turns a path back into its route", () => {
    expect(
      routeOf("/api/v1/products/acme/data/events", {
        account_id: "acme",
        product_id: "data",
      })
    ).toBe("/api/v1/products/[account_id]/[product_id]/events");
  });

  it("marks a failure with its exception", () => {
    reportFailure("boom", new Error("bad"));
    expect(calls).toEqual(["exception bad", "status error boom"]);
  });

  it("records a failing span and rethrows", async () => {
    await expect(
      inSpan(
        "step",
        async () => {
          throw new Error("nope");
        },
        { "account.id": "acme" }
      )
    ).rejects.toThrow("nope");
    expect(calls).toEqual(["attr account.id=acme", "exception nope", "status error step"]);
    await expect(inSpan("ok", async () => 7)).resolves.toBe(7);
  });

  it("just runs the step outside a Worker", async () => {
    (getCloudflareContext as jest.Mock).mockImplementation(() => {
      throw new Error("no context");
    });
    await expect(inSpan("step", async () => 1)).resolves.toBe(1);
    expect(() => tagRequest("x")).not.toThrow();
    expect(() => reportFailure("x")).not.toThrow();
  });
});

describe("S3StorageClient", () => {
  it("sends traceparent without signing it", async () => {
    withSpan();
    const seen: Record<string, string>[] = [];
    const storage = new S3StorageClient({
      endpoint: "http://proxy.test",
      credentials: {
        accessKeyId: "AKIA",
        secretAccessKey: "secret",
        sessionToken: "token",
        expiration: "2999-01-01T00:00:00Z",
      },
    });
    const client = (storage as unknown as { client: S3Client }).client;
    client.config.requestHandler = {
      handle: async (req: { headers: Record<string, string> }) => {
        seen.push({ ...req.headers });
        return { response: { statusCode: 200, headers: {}, body: undefined } };
      },
      destroy: () => {},
    } as never;
    await client.send(new HeadObjectCommand({ Bucket: "a", Key: "p/k" })).catch(() => {});

    expect(seen[0].traceparent).toBe(`00-${TRACE}-${SPAN}-00`);
    expect(seen[0].authorization).toMatch(/Signature=/);
    expect(seen[0].authorization).not.toMatch(/traceparent/);
  });
});
