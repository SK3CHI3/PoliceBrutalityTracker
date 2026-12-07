import { kenyanCounties } from '@/data/mockData';

/**
 * Utility functions for normalizing county names to handle variations
 * and ensure consistent data aggregation across the application
 */

/**
 * Normalize county names to handle common variations
 * This ensures that "Nairobi", "Nairobi City", "Nairobi County" are all treated as "Nairobi"
 */
// Compare county names ignoring case, spaces, hyphens and apostrophes, so
// "uasin gishu", "Trans-Nzoia" and "Elgeyo Marakwet" all find their county.
const countyKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
const CANONICAL_COUNTIES = new Map(kenyanCounties.map((c) => [countyKey(c), c]));

// Towns and other names that sometimes arrive in the county field
const TOWN_TO_COUNTY: Record<string, string> = {
  nairobicity: 'Nairobi',
  nairobicounty: 'Nairobi',
  nairobimetropolitan: 'Nairobi',
  mombasacity: 'Mombasa',
  mombasaisland: 'Mombasa',
  kisumucity: 'Kisumu',
  nakurutown: 'Nakuru',
  eldoret: 'Uasin Gishu',
  thika: 'Kiambu',
  kitale: 'Trans Nzoia',
  malindi: 'Kilifi',
  moyale: 'Marsabit',
};

/**
 * Map any spelling of a county to its canonical name from `kenyanCounties`.
 * Returns 'Unknown County' for missing or placeholder values.
 */
export const normalizeCountyName = (county: string | null | undefined): string => {
  const raw = (county || '').trim();
  if (!raw) return 'Unknown County';
  const key = countyKey(raw);
  if (!key || key === 'unknown' || key === 'unknowncounty') return 'Unknown County';
  const direct = CANONICAL_COUNTIES.get(key) || TOWN_TO_COUNTY[key];
  if (direct) return direct;
  // "Kakamega Town", "Nyeri County" and the like
  const stripped = key.replace(/(county|town|city)$/, '');
  return CANONICAL_COUNTIES.get(stripped) || raw.replace(/(^|s)S/g, (ch) => ch.toUpperCase());
};

/**
 * Get county statistics with normalized names
 */
export const getCountyStatistics = (cases: any[]) => {
  if (!cases || cases.length === 0) return [];
  
  const countyCount: { [key: string]: number } = {};
  
  cases.forEach(case_ => {
    const normalizedCounty = normalizeCountyName(case_.county);
    countyCount[normalizedCounty] = (countyCount[normalizedCounty] || 0) + 1;
  });
  
  return Object.entries(countyCount)
    .sort(([, a], [, b]) => b - a)
    .map(([county, count], index) => ({
      county,
      count,
      rank: index + 1,
      percentage: Math.round((count / cases.length) * 100)
    }));
};

/**
 * Get top N counties by incident count
 */
export const getTopCounties = (cases: any[], limit: number = 3) => {
  return getCountyStatistics(cases).slice(0, limit);
};
