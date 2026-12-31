// The countries that get a page per zone (/times/bn/brn01/), so searches
// like "waktu solat Tutong" can find them. Read from the simplesolat-data
// CDN at build time; the times themselves load in the browser, so the site
// only needs rebuilding when zones are added or renamed.
import type { Lang } from "./month";
import {
  CDN,
  getCountries,
  getZones,
  nowIn,
  zoneFolder,
  type Country,
  type Zone,
} from "./times";

export type PageCountry = {
  code: string;
  slug: string;
  lang: Lang;
  // The name used in page titles.
  name: string;
};

// English for now (user, 2026-10-30); the pages can switch to Malay ("ms")
// with the rest of the site.
export const PAGE_COUNTRIES: PageCountry[] = [
  { code: "BN", slug: "bn", lang: "en", name: "Brunei" },
  { code: "MY", slug: "my", lang: "en", name: "Malaysia" },
  { code: "SG", slug: "sg", lang: "en", name: "Singapore" },
  { code: "LK", slug: "lk", lang: "en", name: "Sri Lanka" },
];

export const hasZonePages = (code: string) =>
  PAGE_COUNTRIES.some((c) => c.code === code);

export const countryPath = (code: string) => `/times/${code.toLowerCase()}/`;

export const zonePath = (countryCode: string, zoneCode: string) =>
  `/times/${countryCode.toLowerCase()}/${zoneCode.toLowerCase()}/`;

export type CountryWithZones = PageCountry & {
  country: Country;
  zones: Zone[];
};

let cache: Promise<CountryWithZones[]> | undefined;

export function getPageCountries(): Promise<CountryWithZones[]> {
  cache ??= (async () => {
    const countries = await getCountries();
    return Promise.all(
      PAGE_COUNTRIES.map(async (pc) => {
        const country = countries.find((c) => c.code === pc.code);
        if (!country) throw new Error(`${pc.code} missing from countries.yaml`);
        const listed = (await getZones(pc.code)).filter((z) => !z.hidden);
        const zones = await withTimesThisMonth(pc.code, listed);
        return { ...pc, country, zones };
      }),
    );
  })();
  return cache;
}

// Only zones that have times this month get a page: a zone that starts on a
// later date (Selangor's SGR04-09 from 2027) appears at the first build once
// its times begin, instead of a page with nothing to show. A zone is only
// left out when its month file is clearly missing (404), never on a network
// error.
async function withTimesThisMonth(cc: string, zones: Zone[]): Promise<Zone[]> {
  const keep = await Promise.all(
    zones.map(async (z) => {
      // The zone's own date: builds run in UTC, 8 hours behind Malaysia.
      const month = nowIn(z.timezone).date.slice(0, 7);
      try {
        const res = await fetch(
          `${CDN}/prayer-times/${cc}/${zoneFolder(z, month)}/${month}.json`,
          {
            method: "HEAD",
          },
        );
        return res.status !== 404;
      } catch {
        return true;
      }
    }),
  );
  return zones.filter((_, i) => keep[i]);
}

// Zones grouped by state, in the data's order.
export function byState(zones: Zone[]): [string, Zone[]][] {
  const groups = new Map<string, Zone[]>();
  for (const z of zones)
    groups.set(z.state, [...(groups.get(z.state) ?? []), z]);
  return [...groups];
}
