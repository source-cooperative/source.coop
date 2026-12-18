// Everything the overview says. views.js (overview) and tour.js only draw it.
// "source" names the files in Source's code a part is based on ("repo:path" under
// github.com/source-cooperative). See scripts/explainer/check-sources.mjs.
window.CONTENT = window.CONTENT || {};
CONTENT.overview = {
  // Rail labels, by scene id, in scene order.
  rail: {
    overview: "Overview",
    storage: "Bring data from anywhere",
    product: "Product",
    people: "People and software",
    reuse: "Examples",
    more: "Explore Source",
  },

  opening: {
    title: "Source Cooperative",
    titleEnd: "Explained",
    tagline: "Data publishing at any scale for everyone.",
    // The opening image for each saved product (context.js "preview"): compare() arguments.
    previews: {
      fields: ["media/fields/kansas.webp", "media/fields/boundaries.svg", "Satellite", "Fields", "Reveal predicted field boundaries in Kansas", 38, "fields"],
      water: ["media/previews/base.webp", "media/previews/waternet.webp", "TDX-Hydro", "WaterNet", "Reveal WaterNet predictions in Ethiopia", 38],
      planet: ["media/planet/2018-01-03.png", "media/planet/2018-07-12.png", "January", "July", "Compare January and July 2018", 38],
    },
    // Caption under the opening image, by the product's preview type.
    captions: { fields: "Kansas, USA · 2023", water: "Ethiopia · Predicted streams", planet: "France · 2018" },
    wire: "Publish",
    next: "Where do my files go?",
  },

  storage: {
    title: "Bring data from anywhere",
    local: { title: "On your computer", text: ["Upload files or a folder to Source.", "No bucket needed."] },
    cloud: { title: "In the cloud", text: "Connect your storage. Files stay in place." },
    switchProvider: ". Show another cloud provider",
    catalog: "Source catalog",
    // Rows of the catalog, top to bottom. "preset" reuses a product from context.js.
    rows: [
      { preset: "planet/rapidai4eo" },
      { preset: "ftw/global-data-2e", label: "Global fields · 2nd ed." },
      {
        product: "tyler/rle-files",
        publisher: "Tyler Erickson",
        title: "RLE Assessment Files",
        cloud: "Google Cloud",
        provider: "gcs",
      },
    ],
    deep: { label: "Explore publishing options", href: "publish.html" },
  },

  // The product window. Its seven parts come in three groups: what the publisher writes on Source,
  // the objects in the bucket, and what Source adds.
  anatomy: {
    title: "Anatomy of a data product",
    label: "Product features",
    groups: [
      {
        label: "Written on Source",
        parts: [
          ["id", "Product ID"],
          ["title", "Title"],
          ["description", "Description"],
          ["publisher", "Publisher"],
          ["visibility", "Visibility"],
        ],
        source: [
          "source.coop:src/types/product.ts",
          "source.coop:src/components/features/products/ProductMetaContent.tsx",
        ],
      },
      {
        label: "In the bucket",
        parts: [["files", "Contents"]],
        source: ["source.coop:src/types/storage.ts", "data.source.coop:src/handlers.rs"],
      },
      {
        label: "Added by Source",
        parts: [["analytics", "Analytics"]],
        source: [
          "data.source.coop:src/analytics.rs",
          "source.coop:src/components/features/analytics/UsageCard.tsx",
        ],
      },
    ],
    // Words inside the window
    details: "Details",
    visibility: "Visibility",
    publisher: "Publisher",
    sampleFolder: "Sample files",
    analytics: "Analytics",
    stats: { requests: "Requests", downloads: "Downloads", served: "Data served", countries: "Countries" },
    // FTW second edition product page and vector/2023 listing, captured 17 Dec 2026.
    ftw: {
      account: "ftw",
      product: "global-data-2e",
      title: "Global Fields of The World (FTW) 2nd Edition",
      description: "Predicted agricultural field boundaries around the world, 2017–2025.",
      publisher: "Fields of The World",
      visibility: "Public",
      folder: "vector/2023/",
      file: "fields-2023.pmtiles",
      files: [
        { name: "zone=14", dir: true },
        { name: "README.md", size: "1.75 KB" },
        { name: "collection.json", size: "28.56 KB" },
        { name: "cells-2023.pmtiles", size: "130.55 MB" },
        { name: "cells_a5r7_2023.parquet", size: "2.15 MB" },
        { name: "fields-2023.pmtiles", size: "39.74 GB" },
      ],
    },
  },

  people: {
    label: "One product for people and software",
    people: "For people",
    software: "For software",
    softwareHref: "use.html#direct",
    browse: "Browse files on Source",
    browseProduct: "Browse the product",
    copyFile: "file URL",
    copyEndpoint: "data endpoint",
    view: "View on Source",
    deep: { label: "Follow a file request", href: "hood.html" },
    // FTW previews. Records from utm14.parquet, row group 253 (see ATTRIBUTION.md). Areas rounded, shapes simplified.
    map: {
      label: "Kansas, USA · 2023",
      image: "Kansas farmland",
      overlay: "Predicted 2023 field boundaries",
    },
    table: {
      label: "4 of 4,231,710 rows",
      caption: "Four Kansas field predictions from utm14.parquet",
      columns: ["Field ID", "Area (m²)", "Score"],
      scoreTitle: "Mean model score from 0 to 100",
      rows: [
        [
          "14SLG_0_0-18893",
          "469,509",
          94,
          "M12,1 16,1 20,3 23,6 25,11 25,15 24,19 21,22 16,25 11,25 12,15 7,23 4,20 1,15 1,11 4,5 7,3Z",
        ],
        ["14SLG_0_0-18957", "849,219", 94, "M4,1 22,1 22,25 4,25Z"],
        ["14SLG_0_0-18918", "863,366", 95, "M1,9 25,9 25,17 1,17Z"],
        ["14SLG_0_0-18874", "381,064", 89, "M25,2 25,24 1,24 1,4 7,11 11,12 15,12 21,9Z"],
      ],
    },
    readme: {
      label: "README.md",
      title: "Fields of the World",
      text: [
        "Global field boundaries predicted from satellite imagery, 2017–2025.",
        "Each year has one GeoParquet file per UTM zone and a PMTiles map.",
      ],
    },
  },

  reuse: {
    title: "What people have already built",
    next: "Explore Source",
    items: [
      {
        id: "fika",
        name: "Fika",
        format: "PMTiles",
        short: "Stream maps for footbridge planning",
        href: "use.html#fika",
        preview: {
          compare: [
            "media/previews/base.webp",
            "media/previews/waternet.webp",
            "TDX-Hydro",
            "WaterNet",
            "Compare TDX-Hydro and WaterNet in Ethiopia",
            34,
          ],
        },
      },
      {
        id: "earth-genome",
        name: "Earth Genome",
        format: "GeoTIFF",
        short: "Annual satellite mosaics",
        href: "use.html#earth-genome",
        preview: {
          compare: [
            "media/river/2018.webp",
            "media/river/2023.webp",
            "2018",
            "2023",
            "Compare the 2018 and 2023 satellite mosaics of Peru",
            50,
          ],
        },
      },
      {
        id: "dynamical",
        name: "dynamical.org",
        format: "Zarr",
        short: "A 48-hour weather forecast archive",
        href: "use.html#dynamical",
        preview: {
          forecast: {
            frames: "media/previews/hrrr",
            alt: "Forecast of air temperature over the contiguous US",
            scale: ["−15°", "40°C"],
            label: "Forecast lead time",
            min: 0,
            max: 8,
            value: 2,
            step: (i) => "+" + i * 6 + " h",
          },
        },
      },
    ],
  },

  more: {
    title: "Explore Source",
    artwork: { publish: "publish", use: "gallery", accounts: "permissions", hood: "request" },
  },
};
