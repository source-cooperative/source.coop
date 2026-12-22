# Data and assets

The interactive previews use small local extracts. Public source paths and original sizes are recorded in [the Use data content](content/use.js). Check attribution and redistribution terms for each source before any public release.

The Planet Fusion RGB images are from [RapidAI4EO](https://source.coop/planet/rapidai4eo) under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). The walkthrough also uses [Fields of the World](https://source.coop/ftw/global-data-2e) and [WaterNet](https://source.coop/fika/waternet).

IBM Plex Sans and IBM Plex Mono are distributed under the SIL Open Font License. License files are in [assets/fonts](assets/fonts/). Product and cloud marks belong to their respective owners.

## Preview extracts

| Format | Extract |
|---|---|
| 3D | Smithsonian USNM153798 via Harvard (CC0). Read the glTF buffer, center the 119,694 positions and quantize at 450 units per coordinate into Int16, then Int8 normals scaled by 127 and the original 450,000 Uint32 indices. The renderer lights the geometry in WebGL2. |
| PMTiles | Protomaps v4, © OpenStreetMap contributors. Read six Paris tiles at z14, x8297–8299, y5636–5637. Decode buildings, green space, water and streets, simplify at four tile units, then scale 4096 to 512 and assemble local paths for Canvas. |
| GeoTIFF | GEBCO 2025 Grid, overview 6, every second row and column starting at row 1 and column 0. Signed elevations in metres, 675 × 337. |
| Zarr | NOAA HRRR from dynamical.org (CC BY 4.0). 2 m temperature initialized at 12 UTC on 27 May 2026. Shard `temperature_2m/c/11500/0/0/0`, chunk 15 (grid rows 530–794 and columns 900–1199). Decoded with Blosc and sampled at every second point for all 49 lead hours, north up. Values stored in quarter degrees Celsius. |
| Icechunk | NOAA sea surface temperature from `bkr/aoml`, snapshot `910CGXK6RZPCAR0FW2WG`. Read chunk zero for time, longitude, latitude and sst. First 160 finite sea temperatures on 1 January 2012. |
| Parquet | Fields of the World 2023 zone 14. First 120 rows of group 0 with ID, area, perimeter and score. |
| STAC GeoParquet | Maxar Open Data, 120 evenly spaced rows from 14,979 records. |
| CSV | Earth Genome inland ports with coordinates rounded to four decimals. |
| Markdown and text | The FTW README opening and Planet disaster data llms.txt. Escaped text with basic formatting. |
| STAC and JSON | Child links in Planet’s disaster catalog and four fields from the first 45 Source Metadata Catalog entries. |
| Image | FTW Matopiba 2018 JPEG. |
| PDF | Seven pages of Planet RapidAI4EO documentation rendered locally by pdftoppm at 1,100 pixels on the long edge. |
| ZIP | LILA BC 12 lakes. Read the central directory and inflate the start of data_12_lakes.csv to show 120 rows from Clear Pond. |

## Tile request pictures

`media/range/` (world, Europe, Japan and Andes) is made from the [GEBCO 2025 Grid](https://doi.org/10.5285/37c52e96-24ea-67ce-e063-7086abc05f29), GEBCO Compilation Group (2025), read from [ausantarctic/gebco](https://source.coop/ausantarctic/gebco) on Source. The grid is in the public domain; GEBCO asks to be credited. Elevations are shaded in Source's ink and bone by `tools/prepare-gebco.cjs`. Not for navigation.
