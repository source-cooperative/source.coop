// Everything the Under the hood page says. pages/hood.js only draws it.
// "source": files in Source's code an entry is based on ("repo:path" under github.com/source-cooperative).
// See code.repos for the reviewed revisions of the website and proxy.
window.CONTENT = window.CONTENT || {};
CONTENT.hood = {
  rail: { parts: "Architecture" },
  parts: {
    title: "How Source works",
    label: "How the website and data proxy connect to storage",
    code: "Code",
    source: [
      "source.coop:src/app/(app)/[account_id]/[product_id]/(product)/[[...path]]/page.tsx",
      "source.coop:src/lib/operations/products.ts",
      "source.coop:src/lib/operations/data-connections.ts",
      "data.source.coop:src/source_api/cache.rs",
      "data.source.coop:src/backend_auth.rs",
    ],
    // A product page also loads a file list through the proxy. This path isolates the metadata.
    views: ["Overview", "Product details", "File request"],
    nodes: {
      browser: ["Browser", ""],
      tools: ["Tools", "GDAL, DuckDB"],
      web: ["source.coop", "Find and manage data products"],
      proxy: ["data.source.coop", "Checks access and serves files"],
      database: ["DynamoDB", "Product metadata"],
      storage: ["Object storage", ""],
    },
    actions: {
      web: ["Shows the title and description", "Returns connection details"],
      proxy: ["", "Checks access and streams the file"],
      list: "Checks access and lists files",
    },
    // The two service calls run in opposite directions. The proxy uses the
    // API's product and connection records to resolve a path, including on reads from tools.
    edges: {
      browse: ["HTTPS", "Browser to website"],
      records: ["", "Website and API to DynamoDB"],
      preview: ["List & preview", "The website uses the data proxy for file listings and previews"],
      locate: ["Find storage", "The proxy uses product and connection records from the API to find storage"],
      request: ["HTTP / S3", "Tools to data proxy"],
      objects: ["", "Data proxy to object storage"],
    },
    // Ids in PROVIDERS (cloud.js). S3-compatible storage connects as S3 with its own endpoint.
    providers: ["gcs", "azure", "s3"],
    compatible: "S3-compatible",
    // Code view uses the same nodes and service calls as the overview.
    references: {
      web: [
        ["Next.js", "Website on Vercel", "source.coop", "src/app", "tree"],
        ["API v1", "Metadata API", "source.coop", "src/app/api/v1", "tree"],
        ["Sign-in", "Ory authentication", "source.coop", "src/lib/api/utils.ts#L61"],
      ],
      database: [
        ["Records", "DynamoDB product records", "source.coop", "deploy/lib/database-construct.ts#L134"],
      ],
      preview: [["S3 client", "File listings and previews", "source.coop", "src/lib/clients/storage.ts#L17"]],
      proxy: [
        ["Rust worker", "Data proxy on Cloudflare Workers", "data.source.coop", "src/lib.rs#L162"],
        ["Analytics", "Cloudflare Analytics Engine", "data.source.coop", "src/analytics.rs#L88"],
      ],
      locate: [
        ["Lookup", "Product and data connection", "data.source.coop", "src/source_api/registry.rs#L174"],
      ],
      storage: [
        ["Providers", "S3, Azure and Google Cloud", "source.coop", "src/types/data-connection.ts#L31"],
      ],
    },
  },

  code: {
    repos: [
      {
        repo: "source.coop",
        sha: "e922f61f9d4d838cf0081e59e34b951ed1c4a6fb",
      },
      {
        repo: "data.source.coop",
        sha: "a973e7a31a0a3dad52283d15eab54a39d661dfd5",
      },
    ],
  },

  todos: [
    "The proxy trusts Ory tokens from auth.source.coop at /.sts: is “Sign-in” the right plain word for that link?",
    "Static S3 keys and Azure SAS tokens never reach the proxy: are they meant to, or should the form drop them?",
    "Azure and Google Cloud workload identity fail closed in the proxy: is signed (private) Azure or GCS storage planned?",
    "Reads have no rate limit in the code (only /.sts exchanges): is anything enforced at Cloudflare?",
  ],
};
