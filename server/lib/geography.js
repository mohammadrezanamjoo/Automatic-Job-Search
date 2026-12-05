export const searchTargetIds = [
  "madrid_onsite",
  "madrid_hybrid",
  "europe_remote",
  "worldwide_remote",
];
const fold = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
const has = (text, term) => ` ${fold(text)} `.includes(` ${fold(term)} `);
const europeCodes =
  "AL AD AM AT AZ BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK".split(
    " ",
  );
const regionNames = [
  new Intl.DisplayNames(["en"], { type: "region" }),
  new Intl.DisplayNames(["es"], { type: "region" }),
];
const europeNames = europeCodes.flatMap((code) =>
  regionNames.map((names) => fold(names.of(code))),
);
const europeCities = new Set(
  "amsterdam|athens|barcelona|basel|belgrade|berlin|bratislava|brussels|bucharest|budapest|copenhagen|dublin|geneva|hamburg|helsinki|kyiv|lisbon|lisboa|ljubljana|london|madrid|milan|milano|munich|oslo|paris|porto|prague|riga|rome|sofia|stockholm|tallinn|vienna|vilnius|warsaw|zagreb|zurich".split(
    "|",
  ),
);
const europeIso3 = new Set(
  "ALB AND ARM AUT AZE BIH BEL BGR BLR CHE CYP CZE DEU DNK EST ESP FIN FRA GBR GEO GRC HRV HUN IRL ISL ITA LIE LTU LUX LVA MCO MDA MNE MKD MLT NLD NOR POL PRT ROU SRB RUS SWE SVN SVK SMR TUR UKR VAT"
    .toLowerCase()
    .split(" "),
);
const isEuropeanCountry = (value) =>
  europeCodes.includes(String(value).toUpperCase()) ||
  europeIso3.has(fold(value)) ||
  europeNames.includes(fold(value));
function isMadrid(job) {
  if (!has(job.location, "Madrid")) return false;
  // Multi-office feeds may report another office's country as the primary country.
  if (/\bmadrid\b.{0,30}\b(spain|espana)\b/.test(fold(job.location)))
    return true;
  if (job.country)
    return ["spain", "espana", "es", "esp", "اسپانیا"].includes(
      fold(job.country),
    );
  return !/\b(united states|usa|new mexico|iowa)\b/.test(fold(job.location));
}
export function remoteCoverage(job) {
  // Applicant restrictions take precedence over a company's office location.
  const explicit = String(job.remote_eligibility || "").trim();
  const text = fold(explicit || `${job.country || ""} ${job.location || ""}`);
  const excludedEurope =
    /\b(?:except|excluding|outside|not in|no applicants from) (?:europe|eu|spain)\b/.test(
      text,
    );
  const countryOnly =
    /\b(?:us|usa|united states|uk|united kingdom|canada|australia|india|spain|germany|france|europe|eu|emea)(?: residents)? only\b|\bonly (?:us|usa|uk|canada|australia|india|spain|germany|france|europe|eu|emea)\b/.test(
      text,
    );
  const worldwide =
    !excludedEurope &&
    !countryOnly &&
    [
      "worldwide",
      "world wide",
      "global",
      "anywhere",
      "any location",
      "anywhere in the world",
      "todo el mundo",
      "mundial",
      "cualquier lugar",
      "سراسر دنیا",
      "جهانی",
    ].some((term) => has(text, term));
  const region =
    /\b(europe|european union|european economic area|eu|eea|emea|europa)\b/.test(
      text,
    );
  const country =
    (!explicit && isEuropeanCountry(job.country)) ||
    isEuropeanCountry(text) ||
    europeNames.some((name) => name.length > 2 && has(text, name)) ||
    (!explicit &&
      !job.country &&
      europeCities.has(
        fold(job.location)
          .replace(/\bremote\b/g, "")
          .trim(),
      ));
  return {
    worldwide,
    europe: !excludedEurope && (worldwide || region || country),
  };
}
export function matchesSearchTarget(job, target) {
  const mode = job.workplace || (job.remote ? "remote" : "unknown");
  if (target === "madrid_onsite") return mode === "onsite" && isMadrid(job);
  if (target === "madrid_hybrid") return mode === "hybrid" && isMadrid(job);
  if (mode !== "remote") return false;
  const coverage = remoteCoverage(job);
  return target === "europe_remote"
    ? coverage.europe
    : target === "worldwide_remote"
      ? coverage.worldwide
      : false;
}
