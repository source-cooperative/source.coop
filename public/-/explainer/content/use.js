// Everything the Use data page says. pages/use.js only draws it.
// "source": files in Source's code a part is based on ("repo:path" under github.com/source-cooperative).
// Every file, size and command below was read or run anonymously on 17 Dec 2026. See ATTRIBUTION.md.
window.CONTENT = window.CONTENT || {};
CONTENT.use = {
  rail: {
    viewers: "Preview files",
    ways: "Access data",
    built: "Use Case Examples",
  },

  // 1. The file types Source previews, one viewer at a time.
  viewers: {
    title: "Preview files in your browser",
    label: "File types Source previews",
    // The source.coop commit these files were read at (8 Dec 2026); the mono links open that version.
    commit: "a96edb2dd6ff309bcc029d0b22ed5630dbc97051",
    codeFiles: {
      external: "source.coop:src/components/features/products/object-browser/ObjectPreviewExternal.tsx",
      internal: "source.coop:src/components/features/products/object-browser/ObjectPreviewInternal.tsx",
      store: "source.coop:src/components/features/products/object-browser/storeViewer.ts",
    },
    // [docs] core-concepts: "Source provides built-in preview functionality for common data formats directly in the browser."
    // The sample key selects a local renderer in pages/previews.js.
    items: [
      {
        name: "3D models",
        sample: "mesh",
        exts: ".glb .gltf .obj .stl",
        code: "external",
        file: ["harvard-lil/smithsonian-open-access", "3d/002f2567-7384-4027-9b99-bcb7a7e6361e/USNM153798_cranium_-400-150k-4096-high.gltf", 2389],
      },
      {
        name: "PMTiles",
        sample: "paris",
        exts: ".pmtiles",
        code: "external",
        file: ["protomaps/openstreetmap", "v4.pmtiles", 134812420554],
      },
      {
        name: "Cloud-optimized GeoTIFF",
        sample: "elevation",
        exts: ".tif .tiff",
        code: "external",
        file: ["ausantarctic/gebco", "GEBCO_2025.tif", 3263078317],
      },
      {
        name: "Zarr",
        sample: "weather",
        exts: ".zarr",
        code: "store",
        file: ["dynamical/noaa-hrrr-forecast-48-hour", "v0.1.0.zarr", 0],
        source: ["source.coop:src/components/features/products/object-browser/storeViewer.ts", "source.coop:src/lib/stores/probe.ts"],
      },
      {
        name: "Icechunk",
        sample: "ocean",
        exts: ".icechunk",
        code: "store",
        file: ["bkr/aoml", "aoml_2012.icechunk", 0],
        source: ["source.coop:src/components/features/products/object-browser/storeViewer.ts", "source.coop:src/lib/files.ts"],
      },
      {
        name: "Parquet",
        sample: "fields",
        exts: ".parquet",
        code: "external",
        file: ["ftw/global-data-2e", "vector/2023/zone=14/utm14.parquet", 3394634682],
      },
      {
        name: "STAC GeoParquet",
        sample: "scenes",
        exts: ".parquet",
        code: "external",
        file: ["maxar/maxar-opendata", "maxar-opendata.parquet", 3671687],
      },
      {
        name: "CSV",
        sample: "ports",
        exts: ".csv .tsv",
        code: "external",
        file: ["earthgenome/food-twin", "inputs/infrastructure/IWWPorts_infrastructure.csv", 44233],
      },
      {
        name: "Markdown",
        sample: "md",
        exts: ".md .markdown",
        code: "internal",
        file: ["ftw/global-data-2e", "README.md", 9020],
        source: ["source.coop:src/components/features/products/object-browser/ObjectPreviewInternal.tsx"],
      },
      {
        name: "Text",
        sample: "txt",
        exts: ".txt",
        code: "internal",
        file: ["planet/disasterdata", "llms.txt", 7123],
        source: ["source.coop:src/components/features/products/object-browser/ObjectPreviewInternal.tsx"],
      },
      {
        name: "STAC catalog",
        sample: "stac",
        exts: ".json",
        code: "external",
        file: ["planet/disasterdata", "catalog.json", 4113],
      },
      {
        name: "JSON",
        sample: "catalog",
        exts: ".json .jsonl .ndjson",
        code: "external",
        file: ["source/metadata-catalog", "catalog.jsonl", 0],
      },
      {
        name: "Images",
        sample: "photo",
        exts: ".png .jpg .webp .svg …",
        code: "external",
        file: ["ftw/global-data-2e", "assets/readme/change-matopiba-2018.jpg", 39455],
      },
      {
        name: "PDF",
        sample: "pdf",
        exts: ".pdf",
        code: "external",
        file: ["planet/rapidai4eo", "documentation.pdf", 247728],
      },
      {
        name: "ZIP",
        sample: "lakes",
        exts: ".zip",
        code: "external",
        file: ["agentmorris/lila-wildlife", "adkres-invasive/data_12_lakes.zip", 158681914],
      },
    ],
    next: "Access data",
    source: [
      "source.coop:src/components/features/products/object-browser/ObjectPreview.tsx",
      "source.coop:src/components/features/products/object-browser/ObjectPreviewExternal.tsx",
    ],
  },

  // 2. One file, the ways to reach it, and its two addresses.
  ways: {
    title: "Access data",
    command: "command",
    exampleLabel: "Example files by cloud provider",
    examples: window.EXPLAINER_DATA.clouds,
    // Named as in the docs' "Data Access Methods" list (https://docs.source.coop/core-concepts),
    // plus the Source CLI (https://docs.source.coop/upload-with-the-cli).
    // `generic`: the command depends only on the file's address, so it is shown for any public product.
    methods: [
      {
        name: "File URL",
        description: "Open the file via Source",
        generic: true,
        address: "file URL",
        command: (f) => f.url,
      },
      {
        name: "Browser",
        description: "Preview on Source",
        generic: true,
        address: "browser link",
        command: (f) => f.page,
        source: ["source.coop:src/components/features/products/object-browser/ObjectSummary.tsx"],
      },
      {
        name: "curl",
        description: "Read the first 1,024 bytes",
        generic: true,
        // Byte-range read: answered 206, content-range bytes 0-1023/231692.
        command: (f) => "curl -r 0-1023 " + f.url,
        source: ["data.source.coop:README.md"],
      },
      {
        name: "AWS CLI",
        description: "Download the file",
        command: (f) => "aws s3 cp " + f.s3 + " . --endpoint-url https://data.source.coop --no-sign-request",
        source: ["data.source.coop:src/lib.rs"],
      },
      {
        name: "GDAL",
        description: "Inspect the GeoTIFF header",
        // Reads the header with range requests: Driver GTiff, 200 × 200, LAYOUT=COG.
        command: (f) => "gdalinfo /vsicurl/" + f.url,
        source: ["data.source.coop:README.md"],
      },
      {
        name: "Source CLI",
        description: "View storage settings",
        // Prints the product with its s3_uri and s3_endpoint, without signing in.
        command: (f) => "source-coop product view " + f.product + " --json",
        source: ["source-coop-cli:src/main.rs"],
      },
    ],
    addresses: {
      label: "File access methods",
      columns: ["Route", "Permissions", "Source analytics", "File access"],
      sourceName: "Source",
      viaSource: "Via Source",
      counted: "Counted",
      excluded: "Not counted",
      cloud: { name: "Direct from cloud", address: "Cloud address" },
      source: ["data.source.coop:src/lib.rs", "data.source.coop:src/analytics.rs", "data.source.coop:src/source_api/registry.rs"],
      cloudSource: ["source.coop:src/components/features/products/object-browser/ObjectSummary.tsx"],
    },
    next: "Use Case Examples",
  },

  // 3. Three case studies on docs.source.coop.
  built: {
    title: "Use Case Examples",
    // Each case: the product, one of its files, and the case study on docs.source.coop.
    items: [
      {
        id: "fika",
        name: "Fika",
        product: "fika/waternet",
        format: "PMTiles",
        file: "pmtiles/1020000010.pmtiles",
        title: "Footbridge planning in Ethiopia",
        caseStudy: "https://docs.source.coop/case-studies/fika",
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
        product: "earthgenome/sentinel2-temporal-mosaics",
        format: "GeoTIFF",
        file: "18LWR_2023-01-01_2024-01-01/TCI.tif",
        title: "The Ucayali River, Peru",
        caseStudy: "https://docs.source.coop/case-studies/earth-genome",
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
        product: "dynamical/noaa-hrrr-forecast-48-hour",
        format: "Zarr",
        file: "v0.1.0.zarr",
        title: "NOAA’s 48-hour forecast",
        caseStudy: "https://docs.source.coop/case-studies/dynamical",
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
};
