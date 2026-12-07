import { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { Download, Link2, Facebook, Twitter, Mail, ChevronDown } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { toPng } from 'html-to-image';
import { Case } from '@/types';
import { normalizeCountyName } from '@/utils/countyNormalization';
import SectionHeading from './SectionHeading';

interface DataModulesProps {
  cases: Case[] | undefined;
  isLoading: boolean;
}

// 2019 Kenya census populations
const COUNTY_POPULATIONS: Record<string, number> = {
  mombasa: 1208333, kwale: 866820, kilifi: 1453787, tanariver: 315943, lamu: 143920,
  taitataveta: 340671, garissa: 841353, wajir: 781263, mandera: 867457, marsabit: 459785,
  isiolo: 268002, meru: 1545714, tharakanithi: 393177, embu: 608599, kitui: 1136187,
  machakos: 1421932, makueni: 987653, nyandarua: 638289, nyeri: 759164, kirinyaga: 610411,
  muranga: 1056640, kiambu: 2417735, turkana: 926976, westpokot: 621241, samburu: 310327,
  transnzoia: 990341, uasingishu: 1163186, elgeyomarakwet: 454480, nandi: 885711,
  baringo: 666763, laikipia: 518560, nakuru: 2162202, narok: 1157873, kajiado: 1117840,
  kericho: 901777, bomet: 875689, kakamega: 1867579, vihiga: 590013, bungoma: 1670570,
  busia: 893681, siaya: 993183, kisumu: 1155574, homabay: 1131950, migori: 1116436,
  kisii: 1266860, nyamira: 605576, nairobi: 4397073,
};

const norm = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const heatColor = (count: number) => {
  if (count <= 0) return '#E3E6E5';
  if (count === 1) return '#E59A9E';
  if (count === 2) return '#C0262D';
  return '#7A1419';
};

const tooltipStyle = {
  backgroundColor: '#F8F9F8',
  border: '1px solid #D3D8DA',
  borderRadius: '6px',
  color: '#18223A',
  fontSize: '13px',
  fontFamily: 'Archivo, sans-serif',
  boxShadow: '0 8px 24px -8px rgba(24,34,58,0.25)',
};

/* Inline highlighted number */
const Num = ({ children }: { children: React.ReactNode }) => (
  <span className="font-extrabold text-death tabular">
    {children}
  </span>
);

/* Year dropdown */
const YearSelect = ({
  value,
  years,
  onChange,
}: {
  value: number;
  years: number[];
  onChange: (y: number) => void;
}) => (
  <span className="relative inline-block">
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label="Select year"
      className="cursor-pointer appearance-none border-b-2 border-ink bg-transparent pr-5 font-bold text-ink focus:outline-none"
    >
      {years.map((y) => (
        <option key={y} value={y} className="bg-card font-bold text-ink">
          {y}
        </option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink" />
  </span>
);

/* County dropdown */
const CountySelect = ({
  value,
  counties,
  onChange,
}: {
  value: string;
  counties: Array<{ county: string; label: string }>;
  onChange: (c: string) => void;
}) => (
  <span className="relative inline-block">
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Select county"
      className="cursor-pointer appearance-none border-b-2 border-ink bg-transparent pr-5 font-bold text-ink focus:outline-none"
    >
      {counties.map((c) => (
        <option key={c.county} value={c.county} className="bg-card font-bold text-ink">
          {c.label}
        </option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink" />
  </span>
);

interface ShareRowProps {
  summary: string;
  onDownload?: () => void;
}

const ShareRow = ({ summary, onDownload }: ShareRowProps) => {
  const url = typeof window !== 'undefined' ? window.location.href : '';

  const copyLink = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success('Link copied.'))
      .catch(() => toast.error("The link couldn't be copied."));
  };

  const open = (href: string) => window.open(href, '_blank', 'noopener');

  const iconBtn = 'rounded p-1.5 text-ink-muted hover:bg-secondary hover:text-ink';

  return (
    <div className="flex items-center justify-between gap-3">
      {onDownload ? (
        <button
          onClick={onDownload}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <Download className="h-3.5 w-3.5" />
          Download graphic
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-0.5">
        <span className="mr-1 text-xs text-ink-muted">Share</span>
        <button onClick={copyLink} className={iconBtn} title="Copy link" aria-label="Copy link">
          <Link2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)}
          className={iconBtn}
          title="Share to Facebook"
          aria-label="Share to Facebook"
        >
          <Facebook className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(summary)}&url=${encodeURIComponent(url)}`)}
          className={iconBtn}
          title="Share to Twitter"
          aria-label="Share to Twitter"
        >
          <Twitter className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => open(`mailto:?subject=${encodeURIComponent('Police brutality data — Kenya')}&body=${encodeURIComponent(summary + '\n\n' + url)}`)}
          className={iconBtn}
          title="Share by email"
          aria-label="Share by email"
        >
          <Mail className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

/* Captures a card as a branded PNG — uses filter to exclude UI elements, includes branding */
const downloadCardAsPng = async (
  ref: React.RefObject<HTMLDivElement | null>,
  filename: string
) => {
  if (!ref.current) return;
  try {
    // Temporarily show export-only elements
    const exportElements = ref.current.querySelectorAll('.export-only');
    exportElements.forEach((el) => {
      (el as HTMLElement).style.display = 'block';
    });

    const dataUrl = await toPng(ref.current, {
      pixelRatio: 3,
      cacheBust: true,
      filter: (node) => {
        // Exclude elements with .no-export class
        if (node instanceof HTMLElement && node.classList.contains('no-export')) {
          return false;
        }
        return true;
      },
    });

    // Hide export-only elements again
    exportElements.forEach((el) => {
      (el as HTMLElement).style.display = 'none';
    });

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  } catch (e) {
    console.error('Download failed:', e);
    toast.error("The image couldn't be created. Try again.");
  }
};

/* Simple card with ref for download */
interface MpvCardProps {
  kicker: string;
  summary: string;
  onDownload?: () => void;
  children: React.ReactNode;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

const MpvCard = ({ kicker, summary, onDownload, children, cardRef }: MpvCardProps) => (
  <div ref={cardRef} className="flex flex-col overflow-hidden rounded-md border border-line bg-card">
    {/* Export-only branding header */}
    <div className="export-only" style={{ padding: '20px 24px 14px', borderBottom: '1px solid #D3D8DA', background: '#F8F9F8' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{ width: '5px', height: '28px', background: '#C0262D', borderRadius: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '18px', fontWeight: 800, color: '#18223A', letterSpacing: '-0.01em', lineHeight: 1.2, fontFamily: 'Archivo, sans-serif' }}>PoliceBrutalityTracker</div>
          <div style={{ fontSize: '11px', fontWeight: 500, color: '#57606B', marginTop: '2px', fontFamily: 'Archivo, sans-serif' }}>Documented police violence in Kenya</div>
        </div>
      </div>
    </div>

    <div className="flex-1 p-6 sm:p-7">
      <h3 className="mb-3 text-sm font-semibold text-ink-muted">{kicker}</h3>
      {children}
    </div>

    {/* Export-only branding footer */}
    <div className="export-only" style={{ padding: '12px 24px', borderTop: '1px solid #D3D8DA', background: '#F8F9F8' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 700, color: '#18223A', fontFamily: 'Archivo, sans-serif' }}>policebrutalitytracker.co.ke</span>
      </div>
    </div>

    {/* ShareRow - excluded from export */}
    <div className="no-export border-t border-line px-6 py-2.5">
      <ShareRow summary={summary} onDownload={onDownload} />
    </div>
  </div>
);

const parseDate = (s: string | null | undefined) => {
  if (!s || s === '') return new Date(NaN); // Return invalid date for null/undefined/empty
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const DataModules = ({ cases, isLoading }: DataModulesProps) => {
  const [hoverDay, setHoverDay] = useState<{ label: string; count: number } | null>(null);

  // Card refs for PNG download
  const recordCardRef = useRef<HTMLDivElement>(null);
  const tollCardRef = useRef<HTMLDivElement>(null);
  const heatmapCardRef = useRef<HTMLDivElement>(null);
  const perCapitaCardRef = useRef<HTMLDivElement>(null);
  const yearOnYearCardRef = useRef<HTMLDivElement>(null);

  const deaths = useMemo(() => {
    return (cases || [])
      .filter((c) => c.type === 'death' && c.date != null)
      .map((c) => ({ date: parseDate(c.date), county: c.county }))
      .filter((d) => !isNaN(d.date.getTime()));
  }, [cases]);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    let min = current;
    for (const d of deaths) {
      const y = d.date.getFullYear();
      if (y < min) min = y;
    }
    const out: number[] = [];
    for (let y = min; y <= current; y++) out.push(y);
    return out;
  }, [deaths]);

  const defaultYear = useMemo(() => {
    const withData = years.filter((y) => deaths.some((d) => d.date.getFullYear() === y));
    return withData.length > 0 ? withData[withData.length - 1] : years[years.length - 1];
  }, [years, deaths]);

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const year = selectedYear ?? defaultYear;
  const currentYear = new Date().getFullYear();

  const yearDeaths = useMemo(() => deaths.filter((d) => d.date.getFullYear() === year), [deaths, year]);

  const dailyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of yearDeaths) {
      const key = `${d.date.getMonth()}-${d.date.getDate()}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [yearDeaths]);

  const daysWithDeaths = dailyCounts.size;

  const prevComparison = useMemo(() => {
    const prevYear = year - 1;
    const cutoff =
      year === currentYear
        ? { m: new Date().getMonth(), d: new Date().getDate() }
        : { m: 11, d: 31 };
    const prevSamePeriod = deaths.filter((d) => {
      if (d.date.getFullYear() !== prevYear) return false;
      const m = d.date.getMonth();
      const day = d.date.getDate();
      return m < cutoff.m || (m === cutoff.m && day <= cutoff.d);
    }).length;
    return { prevYear, prevSamePeriod, diff: yearDeaths.length - prevSamePeriod };
  }, [deaths, year, yearDeaths.length, currentYear]);

  const yearlyCumulative = useMemo(() => {
    return MONTHS_SHORT.map((m, mi) => {
      const row: Record<string, number | string> = { month: m };
      for (const y of years) {
        let cum = 0;
        for (const d of deaths) {
          if (d.date.getFullYear() === y && d.date.getMonth() <= mi) cum += 1;
        }
        row[String(y)] = cum;
      }
      return row;
    });
  }, [deaths, years]);

  const perCapita = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of deaths) {
      const key = norm(normalizeCountyName(d.county));
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([key, count]) => {
        const pop = COUNTY_POPULATIONS[key];
        if (!pop) return null;
        return { county: key, rate: Math.round((count / pop) * 1_000_000 * 10) / 10, count };
      })
      .filter((x): x is { county: string; rate: number; count: number } => x !== null)
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 8)
      .map((x) => ({ ...x, label: x.county.charAt(0).toUpperCase() + x.county.slice(1) }));
  }, [deaths]);

  const CELL = 10;
  const STEP = 13;
  const BLOCK_W = 7 * STEP;
  const BLOCK_H = 18 + 5 * STEP;
  const GAP_X = 24;
  const GAP_Y = 22;
  const PAD = 14;
  const COLS = 4;
  const HEAT_W = PAD * 2 + COLS * BLOCK_W + (COLS - 1) * GAP_X;
  const HEAT_H = PAD * 2 + 3 * BLOCK_H + 2 * GAP_Y;

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const topCounty = perCapita[0];

  const recordStats = useMemo(() => {
    const all = cases || [];
    const counties = new Set(all.map((c) => norm(normalizeCountyName(c.county))));
    let earliestYear: number | null = null;
    for (const c of all) {
      const d = parseDate(c.date);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        if (earliestYear === null || y < earliestYear) earliestYear = y;
      }
    }
    
    // Calculate death rate percentage
    const totalCases = all.length;
    const deathsCount = deaths.length;
    const deathRatePercent = totalCases > 0 
      ? Math.round((deathsCount / totalCases) * 100) 
      : 0;
    
    // Calculate Nairobi percentage of total cases
    const nairobiCases = all.filter(c => 
      norm(normalizeCountyName(c.county)) === 'nairobi'
    ).length;
    const nairobiPercent = totalCases > 0 
      ? Math.round((nairobiCases / totalCases) * 100) 
      : 0;
    
    return {
      totalCases,
      countiesCount: counties.size,
      earliestYear,
      deathsCount,
      deathRatePercent,
      nairobiPercent,
    };
  }, [cases, deaths]);

  // Headline text helpers
  const tollHeadline = year === currentYear
    ? 'Police have killed'
    : 'Police killed';
  const tollSuffix = year === currentYear ? 'so far in' : 'in';
  const daysHeadline = year === currentYear ? 'There have been' : 'There were';
  const daysSuffix = year === currentYear ? 'days so far in' : 'days in';

  return (
    <section id="data" className="py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeading
          align="center"
          title="How many people police have killed, and where"
          subtitle="Every figure here is counted live from the case database. Change the year to look back."
        />

        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[380px] rounded-md bg-line/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Left column */}
            <div className="flex flex-col gap-5">
              {/* Card 01 — the toll */}
              <MpvCard
                kicker="Deaths this year"
                cardRef={tollCardRef}
                summary={`${tollHeadline} ${yearDeaths.length} people ${tollSuffix} ${year}. Every case documented at policebrutalitytracker.co.ke`}
                onDownload={() => downloadCardAsPng(tollCardRef, `the-toll-kenya-${year}.png`)}
              >
                <p className="text-2xl sm:text-[1.75rem] font-bold font-narrow text-ink leading-snug text-balance">
                  {year === currentYear ? (
                    <>Police have killed <Num>{yearDeaths.length}</Num> people in Kenya so far in{' '}
                      <YearSelect value={year} years={years} onChange={setSelectedYear} />.</>
                  ) : (
                    <>Police killed <Num>{yearDeaths.length}</Num> people in Kenya in{' '}
                      <YearSelect value={year} years={years} onChange={setSelectedYear} />.</>
                  )}
                </p>
              </MpvCard>

              {/* Card 02 — day by day */}
              <MpvCard
                kicker="Day by day"
                cardRef={heatmapCardRef}
                summary={`${daysHeadline} ${daysWithDeaths} ${daysSuffix} ${year} when police killed people in Kenya — see the day-by-day record at policebrutalitytracker.co.ke`}
                onDownload={() => downloadCardAsPng(heatmapCardRef, `day-by-day-kenya-${year}.png`)}
              >
                <p className="text-xl sm:text-2xl font-bold font-narrow text-ink leading-snug mb-6 text-balance">
                  {year === currentYear ? (
                    <>There have been <Num>{daysWithDeaths}</Num> days so far in {year} when police killed people in Kenya.</>
                  ) : (
                    <>There were <Num>{daysWithDeaths}</Num> days in {year} when police killed people in Kenya.</>
                  )}
                </p>

                <div>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold text-ink">Killings by police in {year}</h4>
                    <div className="flex items-center gap-2">
                      {hoverDay ? (
                        <span className="text-xs font-semibold text-ink tabular">
                          {hoverDay.label}: <span className="text-death">{hoverDay.count} {hoverDay.count === 1 ? 'death' : 'deaths'}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-ink-muted">Point at a day for its count</span>
                      )}
                      <div className="flex items-center gap-1 text-[11px] text-ink-muted">
                        <span>0</span>
                        {['#E3E6E5', '#E59A9E', '#C0262D', '#7A1419'].map((c) => (
                          <span key={c} className="h-3.5 w-3.5 rounded-sm" style={{ backgroundColor: c }} />
                        ))}
                        <span>3+</span>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto pb-1">
                    <svg
                      viewBox={`0 0 ${HEAT_W} ${HEAT_H}`}
                      className="w-full min-w-[440px] h-auto"
                      role="img"
                      aria-label={`Calendar heatmap of police killings in Kenya, ${year}`}
                    >
                      {MONTHS.map((m, mi) => {
                        const col = mi % COLS;
                        const row = Math.floor(mi / COLS);
                        const bx = PAD + col * (BLOCK_W + GAP_X);
                        const by = PAD + row * (BLOCK_H + GAP_Y);
                        const daysInMonth = new Date(year, mi + 1, 0).getDate();
                        return (
                          <g key={m}>
                            <text x={bx} y={by + 10} fill="#57606B" fontSize="10" fontWeight="600" fontFamily="Archivo, sans-serif">
                              {MONTHS_SHORT[mi]}
                            </text>
                            {Array.from({ length: daysInMonth }).map((_, di) => {
                              const count = dailyCounts.get(`${mi}-${di + 1}`) || 0;
                              const cx = bx + (di % 7) * STEP;
                              const cy = by + 18 + Math.floor(di / 7) * STEP;
                              const dateLabel = `${MONTHS_SHORT[mi]} ${String(di + 1).padStart(2, '0')}, ${year}`;
                              return (
                                <rect
                                  key={di}
                                  x={cx}
                                  y={cy}
                                  width={CELL}
                                  height={CELL}
                                  rx={2.5}
                                  fill={heatColor(count)}
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoverDay({ label: dateLabel, count })}
                                  onMouseLeave={() => setHoverDay(null)}
                                >
                                  <title>{`${dateLabel}: ${count} ${count === 1 ? 'death' : 'deaths'}`}</title>
                                </rect>
                              );
                            })}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              </MpvCard>
            </div>

            {/* Right column */}
            <div className="flex flex-col gap-5">
              {/* Card 03 — per capita */}
              <MpvCard
                kicker="By population"
                cardRef={perCapitaCardRef}
                summary={`${topCounty ? `${topCounty.label} records the highest rate of police killings in Kenya: ${topCounty.rate} per 1 million residents.` : 'Police killings per 1 million residents by county.'} Data at policebrutalitytracker.co.ke`}
                onDownload={() => downloadCardAsPng(perCapitaCardRef, `killings-per-capita-kenya-${years[0]}-${currentYear}.png`)}
              >
                <p className="text-xl sm:text-2xl font-bold font-narrow text-ink leading-snug mb-6 text-balance">
                  {topCounty ? (
                    <>
                      {topCounty.label}{' '}
                      has the highest rate: <Num>{topCounty.rate}</Num> killings per 1 million
                      residents since {years[0]}.
                    </>
                  ) : (
                    <>No county data available yet.</>
                  )}
                </p>

                <div>
                  <h4 className="mb-3 text-sm font-semibold text-ink">
                    Killings per 1 million people, {years[0]}–{currentYear}
                  </h4>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={perCapita} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 0 }}>
                      <CartesianGrid horizontal={false} stroke="#E3E6E5" />
                      <XAxis type="number" tick={{ fill: '#57606B', fontSize: 11, fontFamily: 'Archivo' }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={90}
                        tick={{ fill: '#18223A', fontSize: 12, fontFamily: 'Archivo' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        cursor={{ fill: 'rgba(24,34,58,0.05)' }}
                        formatter={(value: number) => [`${value} per 1M`, 'Rate']}
                      />
                      <Bar dataKey="rate" radius={[0, 4, 4, 0]} barSize={16} label={{ position: 'right', fill: '#18223A', fontSize: 11, fontFamily: 'Archivo' }}>
                        {perCapita.map((entry, index) => (
                          <Cell key={entry.county} fill={index === 0 ? '#C0262D' : '#AEB6BC'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <p className="mt-2 text-xs text-ink-muted">
                    Population data from the 2019 Kenya census
                  </p>
                </div>
              </MpvCard>

              {/* Card 04 — year on year */}
              <MpvCard
                kicker="Compared with last year"
                cardRef={yearOnYearCardRef}
                summary={`Police have killed ${yearDeaths.length} people in Kenya in ${year}, compared with ${prevComparison.prevSamePeriod} in the same period of ${prevComparison.prevYear}. Data at policebrutalitytracker.co.ke`}
                onDownload={() => downloadCardAsPng(yearOnYearCardRef, `year-on-year-kenya-${year}.png`)}
              >
                <p className="text-xl sm:text-2xl font-bold font-narrow text-ink leading-snug mb-6 text-balance">
                  {year === years[0] ? (
                    <>
                      {years[0]} is the first year in our record. Police killed{' '}
                      <Num>{yearDeaths.length}</Num> people.
                    </>
                  ) : (
                    <>
                      Police have killed{' '}
                      <Num>{Math.abs(prevComparison.diff)}</Num>{' '}
                      {prevComparison.diff > 0 ? 'more' : prevComparison.diff < 0 ? 'fewer' : 'the same number of'}{' '}
                      people in {year} compared to the same period in {prevComparison.prevYear}.
                    </>
                  )}
                </p>

                <div>
                  <h4 className="mb-3 text-sm font-semibold text-ink">
                    Running total of killings through each year ({deaths.length} in all)
                  </h4>
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={yearlyCumulative} margin={{ top: 4, right: 8, bottom: 0, left: -24 }}>
                      <CartesianGrid vertical={false} stroke="#E3E6E5" />
                      <XAxis dataKey="month" tick={{ fill: '#57606B', fontSize: 11, fontFamily: 'Archivo' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#57606B', fontSize: 11, fontFamily: 'Archivo' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      {years.map((y) => (
                        <Line
                          key={y}
                          type="monotone"
                          dataKey={String(y)}
                          stroke={y === year ? '#C0262D' : '#C4CACD'}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 3 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </MpvCard>
            </div>
          </div>
          </>
        )}
      </div>
    </section>
  );
};

export default DataModules;
