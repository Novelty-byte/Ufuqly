// Countries in the chat are ISO 3166-1 alpha-2 codes, named with the runtime's own region names
// (Intl.DisplayNames), so no country list is kept by hand. "EU" stands for Europe in general.

const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });

// Region codes that aren't places to study in.
const NOT_PLACES = new Set(["UN", "EZ", "QO", "ZZ", "XA", "XB", "AQ"]);

export const COUNTRY_CODES: readonly string[] = (() => {
  const codes: string[] = [];
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      if (!NOT_PLACES.has(code) && names.of(code)) codes.push(code);
    }
  }
  return codes;
})();

const VALID = new Set(COUNTRY_CODES);

export const isCountryCode = (code: string): boolean => VALID.has(code);

export const countryName = (code: string): string => names.of(code) ?? code;

/** Chips for the countries question: common choices; any other country can be typed. */
export const POPULAR_COUNTRIES = ["US", "GB", "TR", "CN", "SA", "DE", "CA", "AU", "KR", "JP"] as const;

/** Other ways people write these countries (used so a reply may say "UK" for GB). */
export const COUNTRY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  US: ["USA", "US", "America"],
  GB: ["UK", "Britain", "England"],
  TR: ["Turkey", "Türkiye"],
  AE: ["UAE"],
  KR: ["Korea"],
  SA: ["Saudi"],
  EU: ["Europe", "EU"],
};
