import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useCases } from '@/hooks/useCases';
import { normalizeCountyName } from '@/utils/countyNormalization';
import { kenyanCounties } from '@/data/mockData';
import SEOHead from '@/components/SEOHead';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import {
  CASE_GROUPS,
  CASE_TYPES,
  CASE_TYPE_ORDER,
  caseGroup,
  caseTypeLabel,
  displayName,
  formatCaseDate,
  formatPlace,
} from '@/lib/caseTypes';
import { Case } from '@/types';

const PAGE = 100;

const fieldClass =
  'h-10 w-full rounded border border-input bg-card px-3 text-sm text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none';

const CasesIndexPage = () => {
  const { data: cases, isLoading, error, refetch } = useCases();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE);

  const search = params.get('q') || '';
  const county = params.get('county') || '';
  const type = params.get('type') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return (cases || [])
      .filter((c) => {
        const matchesSearch =
          !q ||
          c.victimName?.toLowerCase().includes(q) ||
          c.location?.toLowerCase().includes(q) ||
          c.county?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q);
        const matchesCounty = !county || normalizeCountyName(c.county) === county;
        const matchesType = !type || c.type === type;
        const matchesFrom = !from || (c.date && c.date >= from);
        const matchesTo = !to || (c.date && c.date <= to);
        return matchesSearch && matchesCounty && matchesType && matchesFrom && matchesTo;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [cases, search, county, type, from, to]);

  // Group the visible rows by year — the register is chronological
  const byYear = useMemo(() => {
    const groups: { year: string; rows: Case[] }[] = [];
    for (const c of filtered.slice(0, limit)) {
      const year = c.date ? c.date.slice(0, 4) : 'Date unknown';
      const last = groups[groups.length - 1];
      if (last && last.year === year) last.rows.push(c);
      else groups.push({ year, rows: [c] });
    }
    return groups;
  }, [filtered, limit]);

  const hasFilters = !!(search || county || type || from || to);

  return (
    <>
      <SEOHead
        title="All documented cases | PoliceBrutalityTracker"
        description={`A searchable list of ${cases?.length || 'all'} documented cases of police killings, disappearances and abuse across Kenya's 47 counties.`}
        keywords="police brutality cases, Kenya, case list, police killings, enforced disappearances"
        url="https://policebrutalitytracker.co.ke/cases-index"
      />

      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />

        <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold tracking-tight font-narrow sm:text-5xl">All cases</h1>
          <p className="mt-2 text-lg text-ink-muted">
            {isLoading ? 'Loading…' : `${(cases?.length || 0).toLocaleString()} documented cases, newest first.`}
          </p>

          <form
            role="search"
            onSubmit={(e) => e.preventDefault()}
            className="mt-8 grid gap-3 border-y border-line py-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]"
          >
            <label className="relative">
              <span className="sr-only">Search cases</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
              <input
                type="search"
                value={search}
                onChange={(e) => setParam('q', e.target.value)}
                placeholder="Search names, places, descriptions"
                className={`${fieldClass} pl-9`}
              />
            </label>
            <label>
              <span className="sr-only">County</span>
              <select value={county} onChange={(e) => setParam('county', e.target.value)} className={fieldClass}>
                <option value="">All counties</option>
                {kenyanCounties.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">What happened</span>
              <select value={type} onChange={(e) => setParam('type', e.target.value)} className={fieldClass}>
                <option value="">Every type</option>
                {CASE_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {CASE_TYPES[t].label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">From date</span>
              <input type="date" value={from} onChange={(e) => setParam('from', e.target.value)} className={fieldClass} title="From" />
            </label>
            <label>
              <span className="sr-only">To date</span>
              <input type="date" value={to} onChange={(e) => setParam('to', e.target.value)} className={fieldClass} title="To" />
            </label>
          </form>

          <div className="mt-3 flex items-center justify-between text-sm text-ink-muted">
            <p aria-live="polite">
              {filtered.length.toLocaleString()} {filtered.length === 1 ? 'case' : 'cases'}
              {hasFilters && ' match'}
            </p>
            {hasFilters && (
              <button
                onClick={() => {
                  setParams(new URLSearchParams(), { replace: true });
                  setLimit(PAGE);
                }}
                className="font-semibold text-ink underline underline-offset-4 hover:no-underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {error ? (
            <div className="py-16 text-center">
              <p className="font-semibold">The cases couldn't be loaded.</p>
              <button onClick={() => refetch()} className="mt-3 text-sm font-semibold underline underline-offset-4">
                Try again
              </button>
            </div>
          ) : isLoading ? (
            <div className="mt-6 space-y-2" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-line/60" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-16 text-center text-ink-muted">No cases match. Try fewer filters or a different search.</p>
          ) : (
            <div className="mt-6">
              {byYear.map(({ year, rows }) => (
                <section key={year} aria-labelledby={`y-${year}`} className="mb-8">
                  <h2
                    id={`y-${year}`}
                    className="sticky top-14 z-10 border-b-2 border-ink bg-paper/95 py-2 text-2xl font-bold tabular font-narrow backdrop-blur"
                  >
                    {year}
                  </h2>
                  <ol className="divide-y divide-line">
                    {rows.map((c) => {
                      const color = CASE_GROUPS[caseGroup(c.type)].color;
                      return (
                        <li key={c.id}>
                          <Link
                            to={`/case/${c.id}`}
                            className="group grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 py-3 hover:bg-card sm:grid-cols-[7.5rem_1.4fr_1fr_1.2fr] sm:items-baseline sm:px-2"
                          >
                            <span className="order-2 text-sm text-ink-muted tabular sm:order-none">
                              {formatCaseDate(c.date, 'short')}
                            </span>
                            <span className="order-1 truncate font-semibold group-hover:underline sm:order-none">
                              {displayName(c.victimName)}
                              {c.age ? <span className="font-normal text-ink-muted">, {c.age}</span> : null}
                            </span>
                            <span className="order-3 col-span-2 flex items-center gap-2 text-sm sm:order-none sm:col-span-1">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
                              {caseTypeLabel(c.type)}
                            </span>
                            <span className="order-4 col-span-2 truncate text-sm text-ink-muted sm:order-none sm:col-span-1">
                              {formatPlace(c.location, c.county)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
              {filtered.length > limit && (
                <button
                  onClick={() => setLimit((l) => l + PAGE)}
                  className="h-11 w-full rounded border border-ink/25 bg-card text-sm font-semibold hover:border-ink"
                >
                  Show {Math.min(PAGE, filtered.length - limit)} more of {(filtered.length - limit).toLocaleString()} remaining
                </button>
              )}
            </div>
          )}
        </main>

        <SiteFooter cases={cases} />
      </div>
    </>
  );
};

export default CasesIndexPage;
