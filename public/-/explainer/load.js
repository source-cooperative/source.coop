const paris = (d) =>
  new Date(d).toLocaleDateString("en-GB", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
