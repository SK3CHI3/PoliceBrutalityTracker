import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Case, FilterState } from '@/types';
import { kenyanCounties } from '@/data/mockData';
import { normalizeCountyName } from '@/utils/countyNormalization';
import { matchesFilters } from '@/lib/caseFilters';
import { CASE_GROUPS, CASE_TYPES, CASE_TYPE_ORDER } from '@/lib/caseTypes';

interface DataSidebarProps {
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  filteredCasesCount: number;
  totalCasesCount: number;
  cases: Case[];
}

export const EMPTY_FILTERS: FilterState = {
  search: '',
  counties: [],
  caseTypes: [],
  dateRange: { start: '', end: '' },
};

export function countActiveFilters(f: FilterState): number {
  return (
    f.counties.length + f.caseTypes.length + (f.search ? 1 : 0) + (f.dateRange?.start || f.dateRange?.end ? 1 : 0)
  );
}

const inputClass =
  'h-9 w-full rounded border border-input bg-card px-3 text-sm text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none';

function FilterSection({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const DataSidebar = ({ filters, onFiltersChange, filteredCasesCount, totalCasesCount, cases }: DataSidebarProps) => {
  const [countySearch, setCountySearch] = useState('');

  // Each count respects every filter except its own
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of cases) if (matchesFilters(c, filters, 'caseTypes')) counts[c.type] = (counts[c.type] || 0) + 1;
    return counts;
  }, [cases, filters]);

  const countyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of cases) {
      if (!matchesFilters(c, filters, 'counties')) continue;
      const n = normalizeCountyName(c.county);
      counts[n] = (counts[n] || 0) + 1;
    }
    return counts;
  }, [cases, filters]);

  const toggle = (key: 'caseTypes' | 'counties', value: string, on: boolean) =>
    onFiltersChange({
      ...filters,
      [key]: on ? [...filters[key], value] : filters[key].filter((v) => v !== value),
    });

  const active = countActiveFilters(filters);
  const shownDeaths = useMemo(
    () => cases.filter((c) => c.type === 'death' && matchesFilters(c, filters)).length,
    [cases, filters]
  );
  const counties = kenyanCounties
    .filter((c) => c.toLowerCase().includes(countySearch.toLowerCase()))
    .sort(
      (a, b) =>
        Number(filters.counties.includes(b)) - Number(filters.counties.includes(a)) ||
        (countyCounts[b] || 0) - (countyCounts[a] || 0) ||
        a.localeCompare(b)
    );

  return (
    <div className="flex h-full flex-col bg-card text-ink">
      <div className="px-5 pb-4 pt-5">
        <p className="text-sm text-ink-muted">Showing</p>
        <p className="text-3xl font-bold tabular font-narrow leading-tight">
          {filteredCasesCount.toLocaleString()}
          <span className="text-base font-medium text-ink-muted"> of {totalCasesCount.toLocaleString()} cases</span>
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          including <span className="font-semibold text-death">{shownDeaths.toLocaleString()}</span>{' '}
          {shownDeaths === 1 ? 'death' : 'deaths'}
        </p>
        {active > 0 && (
          <button
            onClick={() => {
              onFiltersChange(EMPTY_FILTERS);
              setCountySearch('');
            }}
            className="mt-2 text-sm font-medium text-ink underline underline-offset-4 hover:no-underline"
          >
            Clear {active} {active === 1 ? 'filter' : 'filters'}
          </button>
        )}
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
        <FilterSection title="Search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              aria-label="Search by name, place or description"
              placeholder="Name, place or description"
              value={filters.search}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              className={`${inputClass} pl-9`}
            />
          </div>
        </FilterSection>

        <FilterSection title="What happened">
          <ul className="space-y-2">
            {CASE_TYPE_ORDER.map((type) => {
              const color = CASE_GROUPS[CASE_TYPES[type].group].color;
              const id = `type-${type}`;
              return (
                <li key={type} className="flex items-center gap-3">
                  <Checkbox
                    id={id}
                    checked={filters.caseTypes.includes(type)}
                    onCheckedChange={(c) => toggle('caseTypes', type, !!c)}
                  />
                  <label htmlFor={id} className="flex flex-1 cursor-pointer items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />
                    <span className="flex-1">{CASE_TYPES[type].label}</span>
                    <span className="tabular text-ink-muted">{typeCounts[type] || 0}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </FilterSection>

        <FilterSection
          title="County"
          aside={
            filters.counties.length > 0 ? (
              <span className="text-xs text-ink-muted">{filters.counties.length} selected</span>
            ) : undefined
          }
        >
          <input
            type="search"
            aria-label="Find a county"
            placeholder="Find a county"
            value={countySearch}
            onChange={(e) => setCountySearch(e.target.value)}
            className={`${inputClass} mb-2`}
          />
          <ul className="custom-scrollbar max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {counties.map((county) => {
              const id = `county-${county}`;
              const n = countyCounts[county] || 0;
              return (
                <li key={county} className="flex items-center gap-3">
                  <Checkbox
                    id={id}
                    checked={filters.counties.includes(county)}
                    onCheckedChange={(c) => toggle('counties', county, !!c)}
                  />
                  <label
                    htmlFor={id}
                    className={`flex flex-1 cursor-pointer justify-between text-sm ${n === 0 ? 'text-ink-faint' : ''}`}
                  >
                    {county}
                    <span className="tabular text-ink-muted">{n}</span>
                  </label>
                </li>
              );
            })}
            {counties.length === 0 && <li className="text-sm text-ink-muted">No county matches “{countySearch}”.</li>}
          </ul>
        </FilterSection>

        <FilterSection title="When">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-ink-muted">
              From
              <input
                type="date"
                value={filters.dateRange?.start || ''}
                onChange={(e) =>
                  onFiltersChange({ ...filters, dateRange: { start: e.target.value, end: filters.dateRange?.end || '' } })
                }
                className={`${inputClass} mt-1 px-2`}
              />
            </label>
            <label className="text-xs text-ink-muted">
              To
              <input
                type="date"
                value={filters.dateRange?.end || ''}
                onChange={(e) =>
                  onFiltersChange({ ...filters, dateRange: { start: filters.dateRange?.start || '', end: e.target.value } })
                }
                className={`${inputClass} mt-1 px-2`}
              />
            </label>
          </div>
        </FilterSection>
      </div>
    </div>
  );
};

export default DataSidebar;
