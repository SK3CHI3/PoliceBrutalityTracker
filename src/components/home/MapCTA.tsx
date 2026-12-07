import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Case } from '@/types';
import { normalizeCountyName } from '@/utils/countyNormalization';
import { CASE_GROUPS, caseGroup, caseTypeLabel, displayName, formatCaseDate } from '@/lib/caseTypes';
import { KENYA_COUNTIES, KENYA_VIEWBOX } from './kenyaCountyShapes';
import SectionHeading from './SectionHeading';

interface MapCTAProps {
  cases: Case[] | undefined;
  isLoading: boolean;
}

const norm = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

// Sequential, one hue (ink), light → dark. Stepped classes read more honestly
// than a continuous opacity scale. Zero gets its own neutral.
const ZERO_FILL = '#E3E6E5';
const RAMP = ['#C9D1DC', '#98A6BD', '#6A7D9C', '#3E5277', '#18223A'];

function niceBreaks(max: number): number[] {
  // Upper bounds of the first four classes; the last class is "above".
  const candidates = [
    [2, 5, 10, 20],
    [5, 10, 25, 50],
    [5, 20, 50, 100],
    [10, 25, 100, 250],
    [25, 100, 250, 500],
  ];
  return candidates.find((b) => max <= b[3] * 2) || candidates[candidates.length - 1];
}

const MapCTA = ({ cases, isLoading }: MapCTAProps) => {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const casesByCounty = useMemo(() => {
    const m = new Map<string, Case[]>();
    for (const c of cases || []) {
      const key = norm(normalizeCountyName(c.county));
      const list = m.get(key) || [];
      list.push(c);
      m.set(key, list);
    }
    return m;
  }, [cases]);

  const maxCount = useMemo(
    () => Math.max(1, ...Array.from(casesByCounty.values(), (l) => l.length)),
    [casesByCounty]
  );
  const breaks = niceBreaks(maxCount);
  const classOf = (n: number) => (n <= 0 ? -1 : breaks.findIndex((b) => n <= b) === -1 ? 4 : breaks.findIndex((b) => n <= b));

  const activeKey = selected || hovered;
  const activeCases = activeKey ? casesByCounty.get(activeKey) || [] : [];
  const activeName = activeKey ? KENYA_COUNTIES.find((s) => norm(s.name) === activeKey)?.name || activeKey : null;

  const national = useMemo(() => {
    const all = cases || [];
    const counties = new Set(all.map((c) => norm(normalizeCountyName(c.county))).filter(Boolean));
    return {
      total: all.length,
      deaths: all.filter((c) => c.type === 'death').length,
      disappeared: all.filter((c) => caseGroup(c.type) === 'disappeared').length,
      counties: counties.size,
    };
  }, [cases]);

  const groupBreakdown = useMemo(() => {
    const counts = { death: 0, disappeared: 0, violence: 0 };
    activeCases.forEach((c) => counts[caseGroup(c.type)]++);
    return counts;
  }, [activeCases]);

  const recentCases = useMemo(
    () =>
      [...activeCases]
        .filter((c) => c.date)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 4),
    [activeCases]
  );

  const legendLabels = [
    `1–${breaks[0]}`,
    `${breaks[0] + 1}–${breaks[1]}`,
    `${breaks[1] + 1}–${breaks[2]}`,
    `${breaks[2] + 1}–${breaks[3]}`,
    `${breaks[3] + 1}+`,
  ];

  return (
    <section id="counties" className="border-y border-line bg-card px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          title="Cases by county"
          subtitle="Darker counties have more documented cases. Select a county to see what happened there."
        />

        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <figure>
            <svg viewBox={KENYA_VIEWBOX} className="h-auto w-full" aria-label="Map of Kenya's 47 counties shaded by number of documented cases">
              {KENYA_COUNTIES.map((shape) => {
                const key = norm(shape.name);
                const n = (casesByCounty.get(key) || []).length;
                const cls = classOf(n);
                const isSelected = selected === key;
                const isActive = activeKey === key;
                return (
                  <path
                    key={shape.name}
                    d={shape.d}
                    fill={cls < 0 ? ZERO_FILL : RAMP[cls]}
                    stroke={isSelected || isActive ? '#C0262D' : '#F8F9F8'}
                    strokeWidth={isSelected ? 2 : isActive ? 1.4 : 0.7}
                    strokeLinejoin="round"
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    aria-label={`${shape.name}: ${n} ${n === 1 ? 'case' : 'cases'}`}
                    className="cursor-pointer outline-none focus-visible:stroke-ink"
                    onMouseEnter={() => setHovered(key)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(key)}
                    onBlur={() => setHovered(null)}
                    onClick={() => setSelected((p) => (p === key ? null : key))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected((p) => (p === key ? null : key));
                      }
                    }}
                  />
                );
              })}
            </svg>
            <figcaption className="mt-5">
              <p className="mb-2 text-sm font-semibold text-ink">Documented cases per county</p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-muted">
                <li className="flex items-center gap-1.5">
                  <span className="h-3 w-5 rounded-sm border border-line" style={{ background: ZERO_FILL }} aria-hidden="true" />
                  None
                </li>
                {RAMP.map((color, i) => (
                  <li key={color} className="flex items-center gap-1.5 tabular">
                    <span className="h-3 w-5 rounded-sm" style={{ background: color }} aria-hidden="true" />
                    {legendLabels[i]}
                  </li>
                ))}
              </ul>
            </figcaption>
          </figure>

          <div className="lg:sticky lg:top-24" aria-live="polite">
            {isLoading ? (
              <div className="space-y-4" aria-busy="true">
                <div className="h-9 w-48 animate-pulse rounded bg-line" />
                <div className="h-24 animate-pulse rounded bg-line/70" />
              </div>
            ) : activeName ? (
              <div>
                <div className="flex items-baseline justify-between gap-4 border-b-2 border-ink pb-3">
                  <h3 className="text-3xl font-bold font-narrow">{activeName}</h3>
                  <p className="text-right">
                    <span className="text-3xl font-bold tabular font-narrow">{activeCases.length}</span>
                    <span className="ml-1.5 text-sm text-ink-muted">{activeCases.length === 1 ? 'case' : 'cases'}</span>
                  </p>
                </div>

                {activeCases.length > 0 ? (
                  <>
                    <dl className="divide-y divide-line">
                      {(Object.keys(groupBreakdown) as (keyof typeof groupBreakdown)[]).map((g) => (
                        <div key={g} className="flex items-center gap-3 py-2.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: CASE_GROUPS[g].color }} aria-hidden="true" />
                          <dt className="flex-1 text-[15px]">{CASE_GROUPS[g].label}</dt>
                          <dd className="font-semibold tabular">{groupBreakdown[g]}</dd>
                        </div>
                      ))}
                    </dl>

                    <h4 className="mb-2 mt-6 text-sm font-semibold text-ink-muted">Most recent</h4>
                    <ul className="divide-y divide-line border-y border-line">
                      {recentCases.map((c) => (
                        <li key={c.id}>
                          <Link to={`/case/${c.id}`} className="group flex items-baseline justify-between gap-3 py-2.5">
                            <span className="min-w-0">
                              <span className="block truncate font-medium group-hover:underline">{displayName(c.victimName)}</span>
                              <span className="text-xs text-ink-muted">{caseTypeLabel(c.type)}</span>
                            </span>
                            <span className="shrink-0 text-sm text-ink-muted tabular">{formatCaseDate(c.date, 'short')}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => navigate('/map')}
                      className="mt-5 h-10 rounded bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft"
                    >
                      See {activeName} on the map
                    </button>
                  </>
                ) : (
                  <p className="pt-4 text-ink-muted">No cases from {activeName} have been documented yet.</p>
                )}
              </div>
            ) : (
              <div>
                <div className="border-b-2 border-ink pb-3">
                  <h3 className="text-3xl font-bold font-narrow">All of Kenya</h3>
                </div>
                <dl className="divide-y divide-line">
                  {[
                    ['Documented cases', national.total, null],
                    ['People killed', national.deaths, CASE_GROUPS.death.color],
                    ['Abducted or disappeared', national.disappeared, CASE_GROUPS.disappeared.color],
                    ['Counties with cases', `${national.counties} of 47`, null],
                  ].map(([label, value, color]) => (
                    <div key={label as string} className="flex items-center gap-3 py-3">
                      {color ? (
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color as string }} aria-hidden="true" />
                      ) : (
                        <span className="w-2.5" aria-hidden="true" />
                      )}
                      <dt className="flex-1 text-[15px]">{label}</dt>
                      <dd className="text-xl font-bold tabular font-narrow">{typeof value === 'number' ? value.toLocaleString() : value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-sm text-ink-muted">Select a county on the map to see its cases.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default MapCTA;
