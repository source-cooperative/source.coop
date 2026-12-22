// Everything the Publish data page says. pages/publish.js only draws it.
// "source": files in Source's code a part is based on ("repo:path" under github.com/source-cooperative).
// Every product, connection, file and number below was read from Source's public API, data proxy or product
// pages on 17 Dec 2026 (anonymous). See ATTRIBUTION.md.
window.CONTENT = window.CONTENT || {};
CONTENT.publish = {
  rail: {
    where: "Connect your files",
    connection: "Data connection",
    measure: "Analytics",
  },

  // 1. Two starting points. `order`: the first one is drawn first and selected when the page opens.
  where: {
    title: "Connect your files",
    apply: {
      note: "Requires publishing access.",
      label: "Apply here",
      href: "https://forms.gle/4weS1hkRjZhQLoPE9",
    },
    pickerLabel: "File location",
    order: ["bucket", "local"],
    // Names, logos and bucket wording come from PROVIDERS (cloud.js).
    bucket: {
      choice: "From a bucket",
      text: "Your files stay in your bucket.",
      guide: { label: "Bucket setup guide", href: "https://docs.source.coop/bring-your-own-bucket" },
      extra: {
        text: "Your own bucket also needs Source’s approval.",
        label: "hello@source.coop",
        href: "mailto:hello@source.coop",
      },
      demo: {
        label: "Example of a Source data connection",
        title: "Create Data Connection",
        provider: "Provider",
        // `field`: the form's own label when it is not the bucket. R2 is set up as S3 with an endpoint.
        providers: [
          { id: "gcs", example: "rle-tyler-rle-cogs" },
          { id: "azure", example: "mlhub" },
          { id: "s3", example: "ctrees-agb-100m-global" },
          { id: "r2", field: "Endpoint", example: "https://<account>.r2.cloudflarestorage.com" },
        ],
      },
      source: [
        "source.coop:src/components/features/data-connections/DataConnectionForm.tsx",
        "source.coop:src/lib/api/authz.ts",
      ],
    },
    local: {
      choice: "From local computer",
      text: "Source stores a copy.",
      guide: { label: "Upload guide", href: "https://docs.source.coop/upload-in-the-browser" },
      extra: {
        text: "Larger uploads:",
        label: "Source CLI",
        href: "https://docs.source.coop/upload-with-the-cli",
      },
      demo: {
        label: "Your files, then the lock icon on your product page, Edit Mode, and Upload Files or Upload Directory",
        folder: "RapidAI4EO",
        dates: ["2018-01-03", "2018-04-13", "2018-07-12"],
        page: "source.coop/your-org/product-id",
        card: "Contents",
        // The product page's own menu, in order. `step` marks the ones to press.
        menu: [
          { label: "Edit Mode", icon: "tick", step: 2 },
          { label: "Read Only" },
          { label: "View Credentials", icon: "eye", rule: true },
          { label: "Upload Files", icon: "upload", step: 3 },
          { label: "Upload Directory", icon: "upload", step: 3 },
        ],
      },
      source: [
        "source.coop:src/components/features/uploader/FetchCredentialsButton.tsx",
        "source.coop:src/components/features/products/object-browser/ProductContentsCard.tsx",
      ],
    },
    next: "Data connection",
  },

  // 2. Storage → Source product → the connection's facts. The first example is drawn when the page opens.
  connection: {
    title: "Data connection",
    pickerLabel: "Choose a cloud provider",
    providers: ["gcs", "azure", "s3"],
    exampleLabel: "Choose a storage example",
    localExample: "aws-opendata-us-west-2",
    guide: { label: "Bucket setup guide", href: "https://docs.source.coop/bring-your-own-bucket" },
    visibility: { label: "Who can see it?", href: "accounts.html#visibility" },
    facts: {
      files: "Files",
      readOnly: "Read only",
      writable: "Writable",
      usedBy: "Who can publish",
      anyPublisher: "Any publisher",
      only: (account) => account + " only",
      products: "Public products",
    },
    notes: [
      "Several products can share a connection. Each product has one.",
      "Private buckets work on AWS S3 only. Others must be public.",
    ],
    // Connection records from GET source.coop/api/v1/data-connections/{id}; products from
    // GET source.coop/api/v1/products (688 public). `count`: public products whose primary mirror is this
    // connection.
    examples: [
      {
        id: "rle-files",
        prefix: "",
        provider: "gcs",
        bucket: "rle-tyler-rle-cogs",
        readOnly: true,
        owner: "tyler",
        count: 1,
        product: "tyler/rle-files",
        publisher: "Tyler Erickson",
        title: "RLE Assessment Files",
      },
      {
        id: "azure-opendata-west-europe",
        prefix: "rapidai4eo/",
        provider: "azure",
        bucket: "radiantearth / mlhub",
        readOnly: true,
        owner: null,
        count: 30,
        product: "planet/rapidai4eo",
        publisher: "Planet",
        title: "RapidAI4EO",
      },
      {
        id: "ctrees--global-aboveground-biomass-100m",
        prefix: "",
        provider: "s3",
        bucket: "ctrees-agb-100m-global",
        readOnly: true,
        owner: "ctrees",
        count: 1,
        product: "ctrees/aboveground-biomass-100m",
        publisher: "CTrees",
        title: "Global aboveground biomass (AGB), 100m",
      },
      {
        id: "aws-opendata-us-west-2",
        prefix: "ftw/global-data-2e/",
        provider: "s3",
        bucket: "us-west-2.opendata.source.coop",
        readOnly: false,
        owner: null,
        count: 538,
        product: "ftw/global-data-2e",
        publisher: "Fields of The World",
        title: "Global Fields of The World (FTW) 2nd Edition",
      },
    ],
    source: [
      "source.coop:src/types/data-connection.ts",
      "source.coop:src/types/product.ts",
      "source.coop:src/lib/data-connections.ts",
      "data.source.coop:src/source_api/registry.rs",
    ],
    // One connection per product since source.coop#834. Private Azure and Google Cloud buckets fail closed.
    limitSource: ["source.coop:src/lib/operations/mirrors.ts", "data.source.coop:src/backend_auth.rs"],
    next: "Analytics",
  },

  // 3. The analytics card everyone sees, then what Maintainers and Owners add.
  measure: {
    title: "Analytics",
    product: { product: "tessera/tessera", title: "TESSERA" },
    switchLabel: "Who is looking",
    roles: [
      ["anyone", "Anyone"],
      ["manager", "Maintainer or Owner"],
    ],
    card: {
      title: "Analytics",
      window: "28 days",
      stats: [
        ["requests", "Requests"],
        ["downloads", "Downloads"],
        ["bytes", "Data served"],
        ["countries", "Countries"],
      ],
      chart: (n) => n + "-day requests",
      chartLabel: "Daily requests. Hover a day to see its numbers.",
      source: [
        "source.coop:src/components/features/analytics/UsageCard.tsx",
        "source.coop:src/components/features/analytics/UsagePanel.tsx",
        "source.coop:src/components/features/analytics/panels.tsx",
        "source.coop:src/lib/clients/analytics/index.ts",
        "source.coop:src/lib/format.ts",
      ],
    },
    // Synthetic detail for a fictional product, independent of the public TESSERA series.
    full: {
      product: "demo/river-atlas",
      notice: "Mock data for a fictional product",
      tab: "Analytics",
      windows: ["7d", "28d", "91d"],
      chosen: "28d",
      // The page's two tabs, side by side here so both show without a click.
      tabs: [
        ["Requests", ["Requests", "Daily avg", "Data served", "Countries"]],
        ["Users", ["Unique IPs", "Registered", "Anon requests"]],
      ],
      groups: [
        ["By country", ["United States", "Germany", "Brazil"]],
        ["Top files", ["rivers.pmtiles", "basins.parquet", "flood.tif"]],
      ],
      // `stats` follow `tabs`. Registered and anonymous requests add up to all requests.
      samples: {
        "7d": {
          stats: ["58.9K", "8.4K", "310 GB", "24", "612", "16.5K", "42.4K"],
          shares: [
            [42, 18, 12],
            [49, 26, 14],
          ],
        },
        "28d": {
          stats: ["205K", "7.3K", "1.1 TB", "41", "1.9K", "65.6K", "139K"],
          shares: [
            [38, 21, 14],
            [54, 23, 12],
          ],
        },
        "91d": {
          stats: ["565K", "6.2K", "3 TB", "58", "4.8K", "203K", "362K"],
          shares: [
            [35, 24, 17],
            [58, 20, 10],
          ],
        },
      },
      source: [
        "source.coop:src/app/(app)/[account_id]/[product_id]/(product)/-/analytics/page.tsx",
        "source.coop:src/components/features/analytics/ProductAnalyticsView.tsx",
        "source.coop:src/components/features/analytics/ProductTabs.tsx",
        "source.coop:src/components/features/analytics/panels.tsx",
        "source.coop:src/lib/api/authz.ts",
      ],
    },
    // Only requests through the data proxy are logged.
    note: "Reads straight from the bucket are not counted.",
    noteSource: ["data.source.coop:src/lib.rs", "data.source.coop:src/analytics.rs"],
  },
};
