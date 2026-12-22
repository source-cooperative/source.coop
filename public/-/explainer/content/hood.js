// Everything the Under the hood page says. pages/hood.js only draws it.
// "source": files in Source's code an entry is based on ("repo:path" under github.com/source-cooperative).
// Commits read: source.coop a96edb2 (8 Dec 2026), data.source.coop efa8915 (2 Dec 2026),
// source-coop-cli ec9b20f (4 Dec 2026). See README.md, “Data”.
window.CONTENT = window.CONTENT || {};
CONTENT.hood = {
  rail: {
    request: "Request",
    parts: "Architecture",
    code: "Guides",
  },

  // GEBCO Compilation Group (2025), GEBCO 2025 Grid. See tools/prepare-gebco.cjs.
  follow: "ausantarctic/gebco",
  request: {
    title: "How Source serves a file",
    listTitle: "How Source lists files",
    access: "Checks access",
    find: "Locates the file",
    findList: "Locates the folder",
    cloudRoot: "s3://us-west-2.opendata.source.coop/ausantarctic/gebco/",
    fikaRoot: "s3://us-west-2.opendata.source.coop/fika/waternet/",
    path: "GEBCO_2025.tif",
    image: "media/range/world.webp",
    size: 3263078317,
    index: [0, 235282],
    // Label, overview-4 tile column and row, offset and compressed length.
    tiles: [
      ["Europe", 5, 1, 10680081, 311805],
      ["Japan", 9, 1, 11969630, 362126],
      ["Andes", 3, 3, 17410776, 329080],
    ],
    planet: {
      product: "planet/rapidai4eo",
      // The file's own georeference: 43.5° N, 0.1° E.
      place: "France",
      cloudRoot: "https://radiantearth.blob.core.windows.net/mlhub/rapidai4eo/",
      path: "imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-12.tif",
      image: "media/planet/2018-07-12.webp",
      index: [0, 418],
      tile: [418, 231274],
    },
    guide:
      "Your map reads the GeoTIFF index to find the tile’s byte range. Source forwards that range to storage and streams the bytes back. Your map draws the tile.",
    single:
      "Your map reads the index and requests the image’s only tile. Source streams those bytes from Azure.",
    other:
      "Your tool requests up to the first 1,024 bytes. Source forwards the range to storage and streams the response back.",
    listing: "Source lists up to ten entries in the connected folder for your tool.",
    source: [
      "data.source.coop:src/lib.rs",
      "data.source.coop:src/source_api/registry.rs",
      "data.source.coop:src/source_api/cache.rs",
      "data.source.coop:src/backend_auth.rs",
      "data.source.coop:src/analytics.rs",
    ],
    next: "Source architecture",
  },

  parts: {
    title: "Source architecture",
    label: "How the website and data proxy connect to storage",
    code: "Code",
    next: "Source guides",
    views: ["Overview", "Product page", "File request"],
    nodes: {
      browser: ["Browser", ""],
      tools: ["Tools", "GDAL, DuckDB"],
      web: ["source.coop", "Website & metadata API"],
      proxy: ["data.source.coop", "S3-compatible data proxy"],
      database: ["DynamoDB", "Product metadata"],
      storage: ["Object storage", ""],
    },
    actions: {
      web: ["Shows product details", "Looks up the data connection"],
      proxy: ["", "Streams the file to your tool"],
      list: "Returns the file list",
    },
    // The two service calls run in opposite directions. The proxy uses the
    // API's product and connection records to resolve a path, including on reads from tools.
    edges: {
      browse: ["HTTPS", "Browser to website"],
      records: ["", "Website and API to DynamoDB"],
      preview: ["Preview files", "The website uses the data proxy for file previews"],
      locate: ["Locate file", "The proxy asks the API where the files are stored"],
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
        ["Sign-in", "Ory authentication", "source.coop", "src/lib/api/utils.ts"],
      ],
      database: [
        ["Records", "DynamoDB product records", "source.coop", "deploy/lib/database-construct.ts#L134"],
      ],
      preview: [["Preview", "S3 client", "source.coop", "src/lib/clients/storage.ts"]],
      proxy: [
        ["Rust worker", "Data proxy on Cloudflare Workers", "data.source.coop", "src/lib.rs#L416"],
        ["Analytics", "Cloudflare Analytics Engine", "data.source.coop", "src/analytics.rs"],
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

  todos: [
    "The proxy trusts Ory tokens from auth.source.coop at /.sts: is “Sign-in” the right plain word for that link?",
    "Static S3 keys and Azure SAS tokens never reach the proxy: are they meant to, or should the form drop them?",
    "Azure and Google Cloud workload identity fail closed in the proxy: is signed (private) Azure or GCS storage planned?",
    "Reads have no rate limit in the code (only /.sts exchanges): is anything enforced at Cloudflare?",
    "Production proxy answers v2.5.6, the clone read is 2.5.5: is the read path the same?",
  ],
};
