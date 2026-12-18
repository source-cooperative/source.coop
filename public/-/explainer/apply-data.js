// Merge verified data into the existing page models before their first render.
// Keep local illustrations, short captions and fictional role examples curated.
if (here === "index") {
  const example = CONTENT.overview.anatomy.ftw;
  const metadata = live.products?.[ftw];
  if (metadata) {
    example.title = metadata.title;
    example.publisher = metadata.publisher;
    for (const f of example.files) if (metadata.sizes?.[f.name]) f.size = units(metadata.sizes[f.name]);
  }
  if (live.ftw) {
    const {days, totals} = live.ftw;
    const start = new Date(days[0][0]), end = new Date(days.at(-1)[0]);
    const from = start.toLocaleDateString("en-US", {month:"short",day:"numeric",timeZone:"UTC",
      ...(start.getUTCFullYear() === end.getUTCFullYear() ? {} : {year:"numeric"})});
    example.analytics = {
      window:days.length + " days",
      requests:pubCount(totals.requests), downloads:pubCount(totals.downloads),
      served:pubBytes(totals.bytes), countries:String(totals.countries),
      period:from + " – " + pubDate(days.at(-1)[0])
    };
  }
}
if (here === "publish" && live.tessera) {
  const {days, totals} = live.tessera;
  const date = new Date(days.at(-1)[0]).toLocaleDateString("en-GB",{dateStyle:"medium",timeZone:"UTC"});
  Object.assign(CONTENT.publish.measure, {days,totals,read:"Read " + date});
}
