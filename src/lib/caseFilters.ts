import { Case, FilterState } from '@/types';
import { normalizeCountyName } from '@/utils/countyNormalization';

type FilterKey = 'search' | 'counties' | 'caseTypes' | 'dateRange';

/**
 * Whether a case passes the filters. `skip` leaves one filter out, which is how
 * the sidebar counts stay useful: the county counts show what you'd get for
 * each county given the other filters you've already picked.
 */
export function matchesFilters(c: Case, f: FilterState, skip?: FilterKey): boolean {
  if (skip !== 'search') {
    const q = f.search?.toLowerCase().trim();
    if (
      q &&
      !(
        c.victimName?.toLowerCase().includes(q) ||
        c.location?.toLowerCase().includes(q) ||
        c.county?.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q)
      )
    )
      return false;
  }
  if (skip !== 'counties' && f.counties.length > 0 && !f.counties.includes(normalizeCountyName(c.county))) return false;
  if (skip !== 'caseTypes' && f.caseTypes.length > 0 && !f.caseTypes.includes(c.type)) return false;
  if (skip !== 'dateRange') {
    let start = f.dateRange?.start || '';
    let end = f.dateRange?.end || '';
    // Someone picking the dates the wrong way round still means "between these"
    if (start && end && start > end) [start, end] = [end, start];
    const d = (c.date || '').slice(0, 10);
    if ((start || end) && !d) return false;
    if (start && d < start) return false;
    if (end && d > end) return false;
  }
  return true;
}
