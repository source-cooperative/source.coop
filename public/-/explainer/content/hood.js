// Everything the Under the hood page says. pages/hood.js only draws it.
// "source": files in Source's code an entry is based on ("repo:path" under github.com/source-cooperative).
// Commits read: source.coop a96edb2 (8 Dec 2026), data.source.coop efa8915 (2 Dec 2026),
// source-coop-cli ec9b20f (4 Dec 2026). See ATTRIBUTION.md.
window.CONTENT = window.CONTENT || {};
CONTENT.hood = {
  rail: {
    request: "Request",
    parts: "Architecture",
    code: "Guides",
  },

  // The read this scene follows: the reader's own product, or, for the default walkthrough,
  // a real product kept on Azure, so the first storage an engineer sees is not Amazon S3.
  follow: "planet/rapidai4eo",

  request: {
    title: "How a file reaches you",
    path: "imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-12.tif",
    image: "media/planet/2018-07-12.png",
    reads: [
      ["GeoTIFF header", "0-417", "418 B"],
      ["Image tile", "418-231691", "231,274 B"],
    ],
    crops: [
      [
        "Full image",
        "200 × 200 px · 3 m per pixel",
        "Your tool reads the header to find the image tile. Source returns the requested bytes from Azure.",
      ],
      [
        "Center crop",
        "100 × 100 px · 300 m across",
        "Your tool turns a bounding box into byte ranges. This file has one tile, so the tool reads it all and crops locally.",
      ],
    ],
    other: "Your tool asks Source for the first kilobyte. Source checks access and forwards the range to storage.",
    listing: "Your tool asks Source for up to ten objects. Source checks access before listing the files.",
    source: [
      "data.source.coop:src/lib.rs",
      "data.source.coop:src/source_api/registry.rs",
      "data.source.coop:src/source_api/cache.rs",
      "data.source.coop:src/backend_auth.rs",
      "data.source.coop:src/analytics.rs",
    ],
    next: "Source Architecture",
  },

  parts: {
    title: "Source Architecture",
    label: "Source website and data proxy",
    code: "Code",
    next: "Source guides",
    defaultNote: "The catalog describes the product. The files live in cloud storage.",
    notes: {
      people: "Open a product page to browse files, read the README or preview data.",
      web: "The website reads the catalog and uses the data proxy to preview files.",
      catalog: "DynamoDB stores product descriptions, accounts, memberships and storage connections.",
      login: "Ory handles sign-in. Source uses your identity to check permissions.",
      api: "The API looks up the product and checks access against the catalog.",
      analytics: "The proxy records requests. The website displays the counts.",
      tools: "Tools can request a whole file or a range of bytes over HTTP.",
      proxy: "The proxy checks access through the API and routes file requests to storage.",
      storage: "Source can serve files from Azure, Google Cloud or Amazon S3.",
    },
    // Each part: plain name, where it runs (shown on hover), and what the code calls it
    // (shown by </>): [text, repo, path, "tree" for a folder], linked at the commit read.
    items: {
      people: { name: "People", where: "in a browser" },
      tools: {
        name: "Tools",
        where: "AWS CLI, GDAL, Python",
        code: ["S3 API", "data.source.coop", "src/lib.rs#L244"],
        source: ["data.source.coop:src/lib.rs"],
      },
      web: {
        name: "source.coop",
        where: "Vercel",
        code: ["src/app/", "source.coop", "src/app", "tree"],
        source: ["source.coop:CONTRIBUTING.md", "source.coop:package.json"],
      },
      api: {
        name: "API",
        sub: "/api/v1",
        where: "Vercel, same app",
        code: ["src/app/api/v1/", "source.coop", "src/app/api/v1", "tree"],
        source: ["source.coop:CONTRIBUTING.md"],
      },
      catalog: {
        name: "Catalog",
        holds: ["products", "accounts", "memberships", "data connections"],
        where: "AWS DynamoDB, us-west-2",
        code: ["DynamoDB, 7 tables", "source.coop", "deploy/lib/database-construct.ts#L40"],
        source: ["source.coop:deploy/lib/database-construct.ts", "source.coop:CONTRIBUTING.md"],
      },
      login: {
        name: "Sign-in",
        where: "Ory, auth.source.coop",
        code: ["@ory/nextjs", "source.coop", "package.json#L35"],
        source: ["source.coop:package.json", "source.coop:CONTRIBUTING.md"],
      },
      analytics: {
        name: "Analytics",
        where: "Cloudflare",
        code: ["Analytics Engine", "data.source.coop", "src/analytics.rs"],
        source: ["data.source.coop:src/analytics.rs", "data.source.coop:wrangler.toml"],
      },
      proxy: {
        name: "data.source.coop",
        where: "Cloudflare Workers, in Rust",
        code: ["source-data-proxy · src/lib.rs", "data.source.coop", "src/lib.rs"],
        source: ["data.source.coop:src/lib.rs", "data.source.coop:wrangler.toml"],
      },
      storage: {
        name: "Storage",
        where: "Source’s buckets or the publisher’s",
        code: ["DataProvider: s3, azure, gcs", "source.coop", "src/types/data-connection.ts#L31"],
        source: ["source.coop:src/types/data-connection.ts"],
      },
    },
    providers: { azure: "Azure", gcs: "Google Cloud", s3: "Amazon S3" },
    // The verb on each line, shown when its first part is hovered. Ids are "from>to".
    // Lines only trickle down: a part shows what it uses, never what uses it.
    lines: {
      "people>web": { verb: "browse" },
      "tools>proxy": { verb: "request", source: ["data.source.coop:src/lib.rs"] },
      "web>proxy": { verb: "gets files via", source: ["source.coop:.env.example"] },
      "web>analytics": { verb: "reads counts", source: ["source.coop:src/lib/clients/analytics/index.ts"] },
      "web>login": { verb: "signs in with", source: ["source.coop:package.json"] },
      "web>catalog": { verb: "metadata", source: ["source.coop:deploy/lib/api-stack.ts"] },
      "api>catalog": { verb: "metadata", source: ["source.coop:deploy/lib/api-stack.ts"] },
      "proxy>api": { verb: "looks up product", source: ["data.source.coop:src/source_api/registry.rs"] },
      "proxy>analytics": { verb: "logs requests", source: ["data.source.coop:src/lib.rs"] },
      "proxy>login": { verb: "trusts sign-ins", source: ["data.source.coop:wrangler.toml"] },
      "proxy>storage": { verb: "read file", source: ["data.source.coop:src/source_api/registry.rs"] },
    },
  },

  code: {
    title: "Source guides",
    repos: [
      {
        repo: "source.coop",
        sha: "a96edb2dd6ff309bcc029d0b22ed5630dbc97051",
      },
      {
        repo: "data.source.coop",
        sha: "efa891524a7a7edf40de9c90b2f7d41607eaaf11",
      },
      {
        repo: "source-coop-cli",
        sha: "ec9b20f7476e3c74d6f8b35f92d4362d369a99da",
      },
    ],
    links: [
      ["Get started with Source", "https://docs.source.coop/", "read"],
      ["Access files from your tools", "https://docs.source.coop/data-proxy", "laptop"],
      ["Upload files from the command line", "https://docs.source.coop/upload-with-the-cli", "upload"],
    ],
  },
};
