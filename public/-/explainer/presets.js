const ftw = "ftw/global-data-2e";
const standard = {
  cloud: PROVIDERS.s3.name,
  provider: "s3",
  bucket: "us-west-2.opendata.source.coop",
  writable: true,
  visibility: "public",
};
const presets = [
  {
    ...standard,
    product: ftw,
    title: "Global Fields of The World (FTW) 2nd Edition",
    publisher: "Fields of The World",
    short: "Fields of the World",
    description: "Predicted agricultural field boundaries, 2017–2025.",
    preview: "fields",
    files: [
      ["vector/2023/fields-2023.pmtiles", 39741770184],
      ["vector/2023/zone=14/utm14.parquet", 3394634682],
      ["README.md", 9020],
    ],
  },
  {
    ...standard,
    product: "fika/waternet",
    title: "WaterNet Global Waterways",
    publisher: "Fika",
    short: "WaterNet",
    description: "Predicted rivers and streams around the world.",
    preview: "water",
    files: [
      ["pmtiles/1020000010.pmtiles", 1550663935],
      ["raster/18_33.tif", 916968175],
      ["README.md", 6467],
    ],
  },
  {
    product: "planet/rapidai4eo",
    title: "RapidAI4EO",
    publisher: "Planet",
    short: "RapidAI4EO",
    description: "Satellite imagery of the same places over time.",
    preview: "planet",
    visibility: "public",
    cloud: PROVIDERS.azure.name,
    provider: "azure",
    bucket: "radiantearth / mlhub",
    writable: false,
    files: ["07-12", "04-13", "01-03"].map((date, i) => [
      "imagery/31N/11E-200N/31N_11E-200N_01_05/PF-SR/2018-" + date + ".tif",
      [231692, 231793, 233822][i],
    ]),
  },
];
