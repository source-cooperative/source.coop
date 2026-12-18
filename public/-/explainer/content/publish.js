// Everything the Publish data page says. pages/publish.js only draws it.
// "source": files in Source's code a part is based on ("repo:path" under github.com/source-cooperative).
// Every product, connection, file and number below was read from Source's public API, data proxy or product
// pages on 17 Dec 2026 (anonymous). See ATTRIBUTION.md.
window.CONTENT = window.CONTENT || {};
CONTENT.publish = {
  rail: {
    where: "Connect your files",
    connection: "Data connection",
    share: "Share the product page",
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
    bucket: {
      choice: "From a bucket",
      text: "Your files stay in your bucket.",
      guide: {
        label: "Bucket setup guide",
        short: "Setup guide",
        href: "https://docs.source.coop/bring-your-own-bucket",
      },
      demo: {
        label: "Example of a Source data connection",
        title: "Create Data Connection",
        provider: "Provider",
        providers: [
          { id: "s3", label: "AWS S3", field: "Bucket", example: "ctrees-agb-100m-global" },
          { id: "azure", label: "Azure Blob", field: "Container Name", example: "mlhub" },
          { id: "gcs", label: "Google Cloud", field: "Bucket", example: "rle-tyler-rle-cogs" },
        ],
        cycle: ["azure", "gcs", "s3"],
      },
      source: ["source.coop:src/components/features/data-connections/DataConnectionForm.tsx"],
    },
    local: {
      choice: "From local computer",
      text: "Source stores a copy.",
      guide: { label: "Upload guide", href: "https://docs.source.coop/data-upload" },
      demo: {
        label: "Example folder in Finder",
        folder: "RapidAI4EO",
        directory: "Documents",
        dates: ["2018-01-03", "2018-04-13", "2018-07-12"],
      },
    },
    next: "Data connection",
  },

  // 2. Storage → Source product → allowed visibility. Azure first.
  connection: {
    title: "Data connection",
    pickerLabel: "Choose a cloud provider",
    providers: [
      ["azure", "Azure", "Microsoft Azure"],
      ["gcs", "GCP", "Google Cloud Platform"],
      ["s3", "AWS S3", "Amazon S3"],
    ],
    exampleLabel: "Choose a storage example",
    localExample: "aws-opendata-us-west-2",
    steps: ["Storage", "Product", "Visibility"],
    guide: { label: "Bucket setup guide", href: "https://docs.source.coop/bring-your-own-bucket" },
    words: {
      details: "Details",
      link: "A connection links the files to a Source product without moving them.",
      choice: "The publisher can list this product or keep it out of search.",
      onlyPublic: "This connection only allows public products.",
      unavailable: "Unavailable: ",
      folders: "Folders",
      multiple:
        "Several products can share a connection. A product can also use connections in different regions or clouds.",
      private:
        "Source can read public files directly. For a private S3 bucket, the owner grants Source access.",
      provider: "Provider",
      readOnly: "Read only",
      yes: "Yes",
      no: "No",
      allowed: "Visibility",
      usedBy: "Who can publish",
      anyPublisher: "Any publisher",
      only: (account) => account + " only",
      products: (n) => (n === 1 ? "1 public product" : n + " public products"),
    },
    visibilities: [
      ["public", "Public"],
      ["unlisted", "Unlisted"],
      ["restricted", "Restricted"],
    ],
    // Connection records from GET source.coop/api/v1/data-connections/{id}; products from
    // GET source.coop/api/v1/products (688 public). `count`: public products whose primary mirror is this
    // connection. `folders`: the first level inside the bucket under each product's prefix, or the
    // bucket root when the prefix is empty. `products`: front first.
    examples: [
      {
        id: "azure-opendata-west-europe",
        prefix: "rapidai4eo/",
        story: "Planet’s RapidAI4EO files are in Azure’s West Europe region.",
        name: "Azure Open Data (West Europe)",
        provider: "azure",
        providerLabel: "Azure Blob",
        bucket: "radiantearth / mlhub",
        where: [
          ["Account Name", "radiantearth"],
          ["Container Name", "mlhub"],
        ],
        readOnly: true,
        allowed: ["public", "unlisted"],
        owner: null,
        count: 30,
        folders: ["rapidai4eo/", "nasa-floods/", "sen12ts/"],
        products: [
          { product: "planet/rapidai4eo", publisher: "Planet", title: "RapidAI4EO" },
          {
            product: "nasa/floods",
            publisher: "National Aeronautics and Space Administration",
            title: "Flood Extent Detection",
          },
          { product: "sen12ts/sen12ts", publisher: "SEN12TS", title: "SEN12TS" },
        ],
      },
      {
        id: "rle-files",
        prefix: "",
        story: "Tyler Erickson’s assessment files live in this Google Cloud bucket.",
        name: "RLE Assessment Files",
        provider: "gcs",
        providerLabel: "Google Cloud",
        bucket: "rle-tyler-rle-cogs",
        where: [["Bucket", "rle-tyler-rle-cogs"]],
        readOnly: true,
        allowed: ["public"],
        owner: "tyler",
        count: 1,
        folders: ["ecosystems/", "ruritania/"],
        products: [
          { product: "tyler/rle-files", publisher: "Tyler Erickson", title: "RLE Assessment Files" },
        ],
      },
      {
        id: "ctrees--global-aboveground-biomass-100m",
        prefix: "",
        story: "CTrees stores its biomass maps in the US West region of Amazon S3.",
        name: "Global aboveground biomass, 100m",
        provider: "s3",
        providerLabel: "AWS S3",
        bucket: "ctrees-agb-100m-global",
        where: [
          ["Bucket", "ctrees-agb-100m-global"],
          ["Region", "us-west-2"],
        ],
        readOnly: true,
        allowed: ["public"],
        owner: "ctrees",
        count: 1,
        folders: ["agb_100m_global/", "cogs/"],
        products: [
          {
            product: "ctrees/aboveground-biomass-100m",
            publisher: "CTrees",
            title: "Global aboveground biomass (AGB), 100m",
          },
        ],
      },
      {
        id: "aws-opendata-us-west-2",
        prefix: "ftw/global-data-2e/",
        story: "Fields of The World uses a bucket managed by Source.",
        name: "AWS Open Data (US-West-2)",
        provider: "s3",
        providerLabel: "AWS S3",
        bucket: "us-west-2.opendata.source.coop",
        where: [
          ["Bucket", "us-west-2.opendata.source.coop"],
          ["Region", "us-west-2"],
        ],
        readOnly: false,
        allowed: ["public", "unlisted"],
        owner: null,
        count: 538,
        folders: ["ftw/global-data-2e/", "tessera/tessera/", "protomaps/openstreetmap/"],
        products: [
          {
            product: "ftw/global-data-2e",
            publisher: "Fields of The World",
            title: "Global Fields of The World (FTW) 2nd Edition",
          },
          { product: "tessera/tessera", publisher: "Tessera", title: "TESSERA" },
          {
            product: "protomaps/openstreetmap",
            publisher: "Protomaps",
            title: "OpenStreetMap Open Data Products",
          },
        ],
      },
    ],
    source: [
      "source.coop:src/types/data-connection.ts",
      "source.coop:src/types/product.ts",
      "source.coop:src/lib/data-connections.ts",
      "data.source.coop:src/source_api/registry.rs",
    ],
    // A product may only take a visibility its connection allows (create, edit, mirrors).
    capSource: [
      "source.coop:src/lib/operations/products.ts",
      "source.coop:src/lib/operations/mirrors.ts",
      "source.coop:src/components/features/products/ProductCreationForm.tsx",
    ],
    next: "Share the product page",
  },

  // 3. Visibility on Source, subject to the connection's allowed_visibilities.
  share: {
    title: "Share the product page",
    guide: { label: "Publishing guide", href: "https://docs.source.coop/create-a-data-product" },
    columns: ["Visibility", "Search & feed", "Who can download?"],
    rows: [
      ["Public", "Listed", "Anyone"],
      ["Unlisted", "Hidden", "Anyone with the link"],
      ["Restricted", "Hidden", "Product members only"],
    ],
    note: "Available options depend on your data connection.",
    visibilitySource: [
      "source.coop:src/components/features/products/ProductCreationForm.tsx",
      "source.coop:src/lib/api/authz.ts",
      "source.coop:src/lib/clients/database/products.ts",
    ],
    next: "Analytics",
  },

  // 4. The analytics card everyone sees, then what Maintainers and Owners add.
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
      labels: ["Requests / day", "Unique IPs", "Registered users", "Anonymous requests"],
      groups: [
        ["Requests by country", ["United States", "Germany", "Brazil"]],
        ["Top files", ["rivers.pmtiles", "basins.parquet", "flood.tif"]],
      ],
      samples: {
        "7d": {
          stats: ["8,420", "612", "83", "72%"],
          shares: [
            [42, 18, 12],
            [49, 26, 14],
          ],
        },
        "28d": {
          stats: ["7,315", "1,904", "246", "68%"],
          shares: [
            [38, 21, 14],
            [54, 23, 12],
          ],
        },
        "91d": {
          stats: ["6,208", "4,830", "517", "64%"],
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
