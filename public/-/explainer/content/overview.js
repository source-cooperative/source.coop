// Everything the overview says. views.js (overview) and tour.js only draw it.
// "source" names the files in Source's code a part is based on ("repo:path" under
// github.com/source-cooperative). See scripts/explainer/check-sources.mjs.
window.CONTENT = window.CONTENT || {};
CONTENT.overview = {
  // Rail labels, by scene id, in scene order.
  rail: {
    overview: "Overview",
    gain: "What Source adds to a bucket",
    storage: "Bring data from anywhere",
    product: "Anatomy of a data product",
    people: "People and software",
    reuse: "Examples",
    more: "Explore Source",
  },

  opening: {
    title: "Source Cooperative",
    titleEnd: "Explained",
    // The opening image for each saved product (context.js "preview"): compare() arguments.
    previews: {
      fields: ["media/fields/kansas.webp", "media/fields/boundaries.svg", "Satellite", "Fields", "Reveal predicted field boundaries in Kansas", 38, "fields"],
      water: ["media/previews/base.webp", "media/previews/waternet.webp", "TDX-Hydro", "WaterNet", "Reveal WaterNet predictions in Ethiopia", 38],
      planet: ["media/planet/2018-01-03.png", "media/planet/2018-07-12.png", "January", "July", "Compare January and July 2018", 38],
    },
    // Caption under the opening image, by the product's preview type.
    captions: { fields: "Kansas, USA · 2023", water: "Ethiopia · Predicted streams", planet: "France · 2018" },
    wire: "Publish",
  },

  // One frame: the raw listing of a bucket becomes the product's page on Source.
  // The last six rows stay where they are and become the page's file list. Sizes and dates
  // come from the public listings, read 22 Dec 2026. Narrow screens show more rows.
  gain: {
    title: "What Source adds to a bucket",
    // In the order they appear. Each one lights up its part of the page.
    items: [
      ["url", "Stable URL"],
      ["title", "Title and publisher"],
      ["map", "Preview"],
      ["usage", "Usage numbers"],
    ],
    example: "Example",
    before: "Show the raw bucket",
    requests: "Requests",
    source: [
      "source.coop:src/components/features/products/ProductMetaContent.tsx",
      "source.coop:src/components/features/analytics/UsageCard.tsx",
    ],
    // Products with a saved listing, preview and usage. Any other product shows the first one, marked as an example.
    products: {
      "ftw/global-data-2e": {
        images: ["media/fields/kansas.webp", "media/fields/boundaries.svg"],
        caption: "Kansas, USA · 2023",
        file: "vector/2023/fields-2023.pmtiles",
        rows: [
          ["AGENTS.md", 5582, "2026-12-04"],
          ["README.md", 9020, "2026-12-04"],
          ["assets/readme/change-matopiba-2018.jpg", 39455, "2026-10-07"],
          ["assets/readme/change-matopiba-2025.jpg", 63121, "2026-10-07"],
          ["catalog.json", 3178, "2026-12-04"],
          ["ftw-logo.svg", 8430, "2026-10-07"],
          ["index/raster-lite.parquet", 223008, "2026-12-04"],
          ["index/raster.parquet", 20386279, "2026-12-04"],
          ["index/vector.parquet", 56848, "2026-12-04"],
          ["intermediate/outlines-compact/2017/01KFS_0_0.parquet", 968172, "2026-10-06"],
          ["intermediate/outlines-compact/2017/04QDK_0_0.parquet", 863716, "2026-10-06"],
          ["intermediate/outlines-compact/2017/04QEJ_0_0.parquet", 795547, "2026-10-06"],
          ["vector/2023/README.md", 1752, "2026-11-25"],
          ["vector/2023/cells-2023.pmtiles", 130553320, "2026-11-25"],
          ["vector/2023/cells_a5r7_2023.parquet", 2152646, "2026-11-25"],
          ["vector/2023/collection.json", 28559, "2026-12-01"],
          ["vector/2023/fields-2023.pmtiles", 39741770184, "2026-11-25"],
          ["vector/2023/zone=14/utm14.parquet", 3394634682, "2026-11-25"],
        ],
      },
      "fika/waternet": {
        images: ["media/previews/waternet.webp"],
        caption: "Ethiopia · Predicted streams",
        file: "pmtiles/1020018110.pmtiles",
        // Requests per day, 25 Nov to 22 Dec 2026, from the product page.
        totals: { requests: 30350, downloads: 2010, bytes: 2799940286880, countries: 28 },
        requests: [150, 110, 250, 820, 10, 3190, 2730, 4620, 590, 310, 60, 60, 5480, 1880, 300, 190, 400, 4720, 1310, 230, 100, 70, 70, 140, 570, 1190, 770, 30],
        start: "2026-11-25",
        rows: [
          ["README.md", 6467, "2026-09-30"],
          ["pmtiles/1020000010.pmtiles", 1550663935, "2024-11-13"],
          ["pmtiles/1020011530.pmtiles", 1656281793, "2024-11-13"],
          ["pmtiles/1020018110.pmtiles", 2193763975, "2024-11-13"],
          ["pmtiles/1020021940.pmtiles", 1725365755, "2024-11-13"],
          ["pmtiles/1020027430.pmtiles", 2537684639, "2024-11-13"],
          ["pmtiles/1020034170.pmtiles", 1469592908, "2024-11-13"],
          ["pmtiles/1020035180.pmtiles", 475301049, "2024-11-13"],
          ["pmtiles/1020040190.pmtiles", 739645206, "2024-11-13"],
          ["pmtiles/2020000010.pmtiles", 1004750643, "2024-11-13"],
          ["pmtiles/2020003440.pmtiles", 1386209100, "2024-11-13"],
          ["raster/10_15.tif", 112922226, "2024-11-08"],
          ["raster/12_17.tif", 198440653, "2024-11-08"],
          ["raster/14_12.tif", 54412491, "2024-11-08"],
          ["raster/15_29.tif", 282505488, "2024-11-08"],
          ["raster/17_14.tif", 70456953, "2024-11-08"],
          ["raster/18_24.tif", 365095479, "2024-11-08"],
          ["raster/18_33.tif", 916968175, "2024-11-08"],
        ],
      },
      "planet/rapidai4eo": {
        images: ["media/planet/2018-07-12.png"],
        caption: "France · 2018",
        file: "imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-12.tif",
        totals: { requests: 1556500, downloads: 1556380, bytes: 40815757680, countries: 14 },
        requests: [0, 10, 1551350, 1610, 10, 20, 20, 1470, 10, 40, 70, 20, 0, 50, 150, 50, 30, 20, 40, 40, 130, 30, 20, 140, 50, 30, 90, 1000],
        start: "2026-11-25",
        rows: [
          ["README.md", 4160, "2023-05-15"],
          ["documentation.pdf", 247728, "2023-05-15"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-03.tif", 241544, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-08.tif", 240191, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-13.tif", 233293, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-18.tif", 235583, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-23.tif", 237319, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-05-28.tif", 238051, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-02.tif", 236975, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-07.tif", 234350, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-12.tif", 237523, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-17.tif", 237607, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-22.tif", 245217, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-06-27.tif", 242463, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-02.tif", 241994, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-07.tif", 235618, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-12.tif", 231692, "2022-08-22"],
          ["imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-07-17.tif", 231917, "2022-08-22"],
        ],
      },
    },
  },

  storage: {
    title: "Bring data from anywhere",
    local: { title: "On your computer", text: ["Upload files or a folder to Source.", "No bucket needed."] },
    cloud: { title: "In the cloud", text: "Connect your storage. Files stay in place." },
    // Keys of PROVIDERS (cloud.js), in this order.
    providers: ["gcs", "azure", "s3", "r2"],
    compatible: "S3-compatible",
    catalog: "Source catalog",
    // Rows of the catalog, top to bottom. "preset" reuses a product from context.js.
    rows: [
      { preset: "planet/rapidai4eo" },
      { preset: "ftw/global-data-2e", label: "Global fields · 2nd ed." },
      {
        product: "tyler/rle-files",
        publisher: "Tyler Erickson",
        title: "RLE Assessment Files",
        provider: "gcs",
      },
    ],
    deep: { label: "Explore publishing options", href: "publish.html" },
  },

  // The product window. Its parts are either in the bucket or on Source, and each has one
  // manager: "by" is a key of "managers". Docs: https://docs.source.coop/core-concepts
  anatomy: {
    title: "Anatomy of a data product",
    label: "Product features",
    managed: "Managed by",
    managers: { bucket: "Bucket owner", publisher: "Publisher", source: "Source" },
    example: "Example",
    groups: [
      {
        id: "bucket",
        label: "In the bucket",
        parts: [
          ["files", "Contents", "bucket"],
          ["license", "License", "bucket"],
        ],
        source: ["source.coop:src/types/storage.ts", "data.source.coop:src/handlers.rs"],
      },
      {
        id: "source",
        label: "On Source",
        parts: [
          ["id", "Product ID", "publisher"],
          ["title", "Title", "publisher"],
          ["description", "Description", "publisher"],
          ["publisher", "Publisher", "publisher"],
          ["visibility", "Visibility", "publisher"],
          ["analytics", "Analytics", "source"],
        ],
        source: [
          "source.coop:src/types/product.ts",
          "source.coop:src/components/features/products/ProductMetaContent.tsx",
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
    // Names and titles as on the Use data page (content/use.js, "built").
    items: [
      {
        id: "fika",
        name: "Fika",
        format: "PMTiles",
        short: "Footbridge planning in Ethiopia",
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
        short: "The Ucayali River, Peru",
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
        short: "NOAA’s 48-hour forecast",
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
