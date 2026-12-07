import { Case } from '@/types';
import { getCountyCentroid } from './countyCentroids';

/**
 * Single source of truth for how case types are named and coloured.
 *
 * A map is a scatter plot, and only three hues stay distinguishable for
 * everyone in that form (validated with the dataviz all-pairs CVD checks on
 * the paper surface). So the seven case types fold into three groups for
 * colour, and the exact type is always written out in text beside it.
 *
 * Red is reserved for deaths. Nothing else on the site uses it.
 */

export type CaseType = Case['type'];
export type CaseGroup = 'death' | 'disappeared' | 'violence';

export const CASE_GROUPS: Record<CaseGroup, { label: string; color: string; soft: string; description: string }> = {
  death: {
    label: 'Killed',
    color: '#C0262D',
    soft: '#F6E3E3',
    description: 'Deaths involving police',
  },
  disappeared: {
    label: 'Abducted or disappeared',
    color: '#6A4CE2',
    soft: '#ECE8FB',
    description: 'Abductions and enforced disappearances',
  },
  violence: {
    label: 'Assaulted or abused',
    color: '#00917F',
    soft: '#DFF1EE',
    description: 'Assault, harassment, unlawful arrest and other abuse',
  },
};

export const CASE_GROUP_ORDER: CaseGroup[] = ['death', 'disappeared', 'violence'];

export const CASE_TYPES: Record<CaseType, { label: string; group: CaseGroup }> = {
  death: { label: 'Death', group: 'death' },
  enforced_disappearance: { label: 'Enforced disappearance', group: 'disappeared' },
  abduction: { label: 'Abduction', group: 'disappeared' },
  assault: { label: 'Assault', group: 'violence' },
  harassment: { label: 'Harassment', group: 'violence' },
  unlawful_arrest: { label: 'Unlawful arrest', group: 'violence' },
  other: { label: 'Other', group: 'violence' },
};

export const CASE_TYPE_ORDER: CaseType[] = [
  'death',
  'enforced_disappearance',
  'abduction',
  'assault',
  'unlawful_arrest',
  'harassment',
  'other',
];

export function caseTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown';
  const meta = CASE_TYPES[type as CaseType];
  if (meta) return meta.label;
  const words = type.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function caseGroup(type: string | null | undefined): CaseGroup {
  return CASE_TYPES[type as CaseType]?.group ?? 'violence';
}

export function caseColor(type: string | null | undefined): string {
  return CASE_GROUPS[caseGroup(type)].color;
}

/** Names of people who died, for the memorial wall. */
export function isMemorialCase(c: Case): boolean {
  return c.type === 'death';
}

/** True when a name is a real name rather than a placeholder. */
export function hasRealName(name: string | null | undefined): boolean {
  const n = (name || '').trim();
  return n.length > 0 && !/^(unknown|unkown|unnamed|unidentified|n\/?a|name not available|name withheld)(\b|$)/i.test(n);
}

/**
 * Many cases only know the county, and were placed on the county centroid.
 * Those must never be presented as a precise location.
 */
export function isApproximateLocation(c: Pick<Case, 'coordinates' | 'county'>): boolean {
  const [lat, lng] = c.coordinates || [];
  if (lat == null || lng == null || (lat === 0 && lng === 0)) return true;
  const centroid = getCountyCentroid(c.county);
  if (!centroid) return false;
  return Math.abs(centroid.lat - lat) < 0.002 && Math.abs(centroid.lng - lng) < 0.002;
}

export function hasMappableLocation(c: Pick<Case, 'coordinates'>): boolean {
  const [lat, lng] = c.coordinates || [];
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !(lat === 0 && lng === 0) &&
    lat > -5.5 &&
    lat < 5.5 &&
    lng > 33 &&
    lng < 42.5
  );
}

export function formatCaseDate(date: string | null | undefined, style: 'long' | 'short' = 'long'): string {
  if (!date) return 'Date unknown';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'Date unknown';
  return d.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  });
}

export function formatPlace(location: string | null | undefined, county: string | null | undefined): string {
  const loc = (location || '').trim();
  // Counties arrive in mixed case from different sources; prefer the canonical name
  const cty = getCountyCentroid(county)?.name || (county || '').trim();
  if (!loc) return cty || 'Location unknown';
  if (!cty || loc.toLowerCase() === cty.toLowerCase() || loc.toLowerCase().includes(cty.toLowerCase())) return loc;
  return `${loc}, ${cty}`;
}

export function displayName(name: string | null | undefined): string {
  return hasRealName(name) ? (name as string).trim() : 'Name withheld or unknown';
}
