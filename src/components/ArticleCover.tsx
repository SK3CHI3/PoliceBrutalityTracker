import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCases } from '@/lib/api';
import type { Case } from '@/types';
import { KENYA_BOUNDS, KENYA_OUTLINE } from '@/lib/kenyaOutline';
import { firstImage } from '@/lib/articleImages';
import {
  CASE_GROUPS,
  CASE_GROUP_ORDER,
  caseGroup,
  caseTypeLabel,
  displayName,
  formatCaseDate,
  formatPlace,
  hasMappableLocation,
  hasRealName,
  isApproximateLocation,
  type CaseGroup,
} from '@/lib/caseTypes';

/**
 * A cover drawn from the record itself: Kenya, the article's cases marked in
 * their colour, every other recorded death as a faint dot. No stock photos and
 * no AI-generated pictures of people or places.
 */

const W = 1200;
const H = 675;
const MAP = { x: 56, y: 44, w: 560, h: H - 88 };
const INK = '#18223A';
const MUTED = '#57606B';

const CASE_LINK = /\/case\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

/** Cases an article is about: its stored case_ids, else the cases it links to. */
export function articleCaseIds(article: { caseIds?: string[]; content?: string }): string[] {
  if (article.caseIds?.length) return article.caseIds;
  const ids = [...(article.content || '').matchAll(CASE_LINK)].map((m) => m[1].toLowerCase());
  return [...new Set(ids)];
}

// Equirectangular projection fitted to the map box; Kenya straddles the equator,
// so no latitude correction is needed.
const scale = Math.min(
  MAP.w / (KENYA_BOUNDS.east - KENYA_BOUNDS.west),
  MAP.h / (KENYA_BOUNDS.north - KENYA_BOUNDS.south)
);
const offsetX = MAP.x + (MAP.w - (KENYA_BOUNDS.east - KENYA_BOUNDS.west) * scale) / 2;
const project = (lng: number, lat: number): [number, number] => [
  offsetX + (lng - KENYA_BOUNDS.west) * scale,
  MAP.y + (KENYA_BOUNDS.north - lat) * scale,
];
const OUTLINE_PATH =
  'M' + KENYA_OUTLINE.map(([lng, lat]) => project(lng, lat).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';

/** Break a string into lines of at most `max` characters, on word boundaries. */
function wrap(text: string, max: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

function dateRange(cases: Case[]): string {
  const dates = cases.map((c) => c.date).filter((d): d is string => !!d).sort();
  if (!dates.length) return '';
  const first = formatCaseDate(dates[0]);
  const last = formatCaseDate(dates[dates.length - 1]);
  if (first === last) return first;
  const [d1, m1, y1] = first.split(' ');
  const [, m2, y2] = last.split(' ');
  if (y1 === y2 && m1 === m2) return `${d1}–${last}`;
  if (y1 === y2) return `${d1} ${m1} – ${last}`;
  return `${first} – ${last}`;
}

interface ArticleCoverProps {
  article: { title: string; category?: string; caseIds?: string[]; content?: string };
  /** 'full' shows all text; 'card' keeps only what stays legible at small sizes. */
  variant?: 'full' | 'card';
  className?: string;
}

const ArticleCover = ({ article, variant = 'full', className = '' }: ArticleCoverProps) => {
  // Shares the cache with the map and case pages
  const { data: allCases = [] } = useQuery({ queryKey: ['cases'], queryFn: fetchCases, staleTime: 5 * 60 * 1000 });
  const ids = articleCaseIds(article);

  const { featured, background, otherDeaths } = useMemo(() => {
    const byId = new Map(allCases.map((c) => [c.id, c]));
    const featured = ids.map((id) => byId.get(id)).filter((c): c is Case => !!c);
    const featuredIds = new Set(featured.map((c) => c.id));
    const otherDeaths = allCases.filter((c) => c.type === 'death' && !featuredIds.has(c.id));
    const background = otherDeaths.filter(hasMappableLocation);
    return { featured, background, otherDeaths };
  }, [allCases, ids.join(',')]);

  const card = variant === 'card';
  const single = featured.length === 1 ? featured[0] : null;
  const mapped = featured.filter(hasMappableLocation);
  const tally = CASE_GROUP_ORDER.map((g) => ({ group: g, n: featured.filter((c) => caseGroup(c.type) === g).length })).filter(
    (t) => t.n > 0
  );
  const accent = single ? CASE_GROUPS[caseGroup(single.type)].color : INK;

  // Right-hand text panel
  const TX = 680;
  const kicker = single ? caseTypeLabel(single.type) : article.category || 'News';
  // Articles about no particular case get the national picture instead of repeating their title
  const national = featured.length === 0;
  const firstYear = national
    ? otherDeaths.reduce((y, c) => (c.date && +c.date.slice(0, 4) < y ? +c.date.slice(0, 4) : y), new Date().getFullYear())
    : 0;
  const headline = single
    ? hasRealName(single.victimName)
      ? displayName(single.victimName)
      : 'Name not published'
    : national
      ? `${otherDeaths.length.toLocaleString('en-KE')} deaths`
      : `${featured.length} ${featured.length === 1 ? 'case' : 'cases'} recorded`;
  const headLines = wrap(headline, card ? 13 : 15, 3);
  const headSize = card ? 76 : 68;
  const subtitle = single
    ? formatPlace(single.location, single.county)
    : national
      ? `involving police, on record since ${firstYear}`
      : dateRange(featured);
  const subLines = wrap(subtitle, 30, 2);

  const label = single
    ? `Map of Kenya marking where ${headline} was ${single.type === 'death' ? 'killed' : 'taken or harmed'}: ${subtitle}.`
    : national
      ? `Map of Kenya with the ${headline} involving police on record.`
      : `Map of Kenya marking the ${featured.length} cases in this article. Faint dots are other deaths on record.`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className={`block h-auto w-full rounded border border-line bg-card ${className}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={W} height={H} fill="#F8F9F8" />
      {/* Faint grid of latitude lines, for a sense of place */}
      {[4, 2, 0, -2, -4].map((lat) => {
        const [, y] = project(KENYA_BOUNDS.west, lat);
        return <line key={lat} x1={MAP.x - 20} x2={MAP.x + MAP.w + 10} y1={y} y2={y} stroke="#D3D8DA" strokeWidth={1} strokeDasharray={lat === 0 ? '0' : '2 6'} />;
      })}
      <path d={OUTLINE_PATH} fill="#EEF0EF" stroke={INK} strokeWidth={2} strokeLinejoin="round" />

      {/* Every other death on record */}
      <g fill={national ? CASE_GROUPS.death.color : INK} fillOpacity={national ? 0.35 : 0.16}>
        {background.map((c) => {
          const [x, y] = project(c.coordinates[1], c.coordinates[0]);
          return <circle key={c.id} cx={x} cy={y} r={2.6} />;
        })}
      </g>

      {/* The article's cases */}
      {mapped.map((c) => {
        const [x, y] = project(c.coordinates[1], c.coordinates[0]);
        const color = CASE_GROUPS[caseGroup(c.type)].color;
        const approx = isApproximateLocation(c);
        const big = mapped.length <= 3;
        return (
          <g key={c.id}>
            <circle cx={x} cy={y} r={big ? 30 : 16} fill={color} fillOpacity={0.14} />
            <circle
              cx={x}
              cy={y}
              r={big ? 11 : 7}
              fill={approx ? '#F8F9F8' : color}
              stroke={color}
              strokeWidth={approx ? 3 : 2.5}
              strokeDasharray={approx ? '4 3' : undefined}
            />
          </g>
        );
      })}

      {/* Divider */}
      <line x1={TX - 36} x2={TX - 36} y1={92} y2={H - 92} stroke="#D3D8DA" strokeWidth={2} />

      <g fontFamily="Archivo, system-ui, sans-serif">
        <text x={TX} y={card ? 150 : 128} fontSize={card ? 34 : 26} fontWeight={600} fill={accent}>
          {kicker}
        </text>
        {headLines.map((line, i) => (
          <text
            key={i}
            x={TX}
            y={(card ? 150 : 128) + 30 + headSize * (i + 1) * 1.02}
            fontSize={headSize}
            fontWeight={800}
            letterSpacing={-1.5}
            fill={INK}
            style={{ fontStretch: '85%' }}
          >
            {line}
          </text>
        ))}
        {(!card || national) &&
          subLines.slice(0, card ? 1 : 2).map((line, i) => (
            <text
              key={i}
              x={TX}
              y={(card ? 150 : 128) + 30 + headSize * headLines.length * 1.02 + (card ? 56 : 52) + i * 36}
              fontSize={card ? 34 : 28}
              fill={MUTED}
            >
              {line}
            </text>
          ))}
        {!card && single?.date && (
          <text x={TX} y={128 + 30 + headSize * headLines.length * 1.02 + 52 + subLines.length * 36 + 4} fontSize={28} fill={MUTED}>
            {formatCaseDate(single.date)}
          </text>
        )}

        {/* Legend or tally */}
        {!card && !single && tally.length > 0 && (
          <g>
            {tally.map((t, i) => (
              <g key={t.group} transform={`translate(${TX}, ${H - 150 - (tally.length - 1 - i) * 44})`}>
                <rect width={18} height={18} y={-15} rx={3} fill={CASE_GROUPS[t.group as CaseGroup].color} />
                <text x={32} fontSize={26} fill={INK}>
                  <tspan fontWeight={700}>{t.n}</tspan> {CASE_GROUPS[t.group as CaseGroup].label.toLowerCase()}
                </text>
              </g>
            ))}
          </g>
        )}
        {!card && (
          <g transform={`translate(${TX}, ${H - 80})`} fontSize={20} fill={MUTED}>
            {single && (
              <>
                <circle cx={8} cy={-7} r={8} fill={isApproximateLocation(single) ? '#F8F9F8' : accent} stroke={accent} strokeWidth={2.5} strokeDasharray={isApproximateLocation(single) ? '3 2' : undefined} />
                <text x={26}>{isApproximateLocation(single) ? 'County only; exact spot not known' : 'Where it happened'}</text>
              </>
            )}
            {!national && (
              <>
                <circle cx={single ? 330 : 8} cy={-7} r={4} fill={INK} fillOpacity={0.3} />
                <text x={single ? 344 : 22}>Other deaths on record</text>
              </>
            )}
          </g>
        )}
      </g>
    </svg>
  );
};

export default ArticleCover;

/** The article's own first image if it has one, otherwise a map cover. */
export function ArticleThumb({
  article,
  variant = 'card',
}: {
  article: { title: string; category?: string; caseIds?: string[]; content?: string };
  variant?: 'full' | 'card';
}) {
  const img = firstImage(article.content);
  if (img) {
    return (
      <img src={img.src} alt="" loading="lazy" className="aspect-[16/9] w-full rounded border border-line bg-paper object-cover" />
    );
  }
  return <ArticleCover article={article} variant={variant} />;
}
