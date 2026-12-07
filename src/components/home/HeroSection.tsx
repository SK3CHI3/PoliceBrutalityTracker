import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Case } from '@/types';
import { caseGroup, isMemorialCase } from '@/lib/caseTypes';

interface HeroSectionProps {
  cases: Case[] | undefined;
  isLoading: boolean;
  /** kept for compatibility with older callers */
  onScrollToData?: () => void;
}

const HeroSection = ({ cases, isLoading }: HeroSectionProps) => {
  const { deaths, total, disappeared, earliestYear } = useMemo(() => {
    const deathCases = (cases || []).filter(isMemorialCase);
    let earliest: number | null = null;
    for (const c of deathCases) {
      const y = c.date ? parseInt(c.date.slice(0, 4), 10) : NaN;
      if (!isNaN(y) && (earliest === null || y < earliest)) earliest = y;
    }
    const all = cases || [];
    return {
      deaths: deathCases.length,
      total: all.length,
      disappeared: all.filter((c) => caseGroup(c.type) === 'disappeared').length,
      earliestYear: earliest,
    };
  }, [cases]);

  return (
    <section aria-labelledby="hero-heading" className="border-b border-line px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-24 lg:pt-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-4xl">
          <h1
            id="hero-heading"
            className="text-[2.6rem] font-extrabold leading-[0.98] tracking-tight font-condensed text-ink text-balance sm:text-6xl lg:text-[5.25rem]"
          >
            {isLoading ? (
              <span className="inline-block h-[0.9em] w-[11ch] animate-pulse rounded bg-line align-middle" aria-label="Loading" />
            ) : (
              <>
                <span className="tabular text-death">{deaths.toLocaleString()}</span> people killed by police in Kenya
              </>
            )}
          </h1>
          <p className="mt-6 max-w-2xl font-serif text-lg leading-relaxed text-ink-muted sm:text-xl">
            {!isLoading && total > 0 && (
              <>
                The record holds {total.toLocaleString()} cases in all: these deaths, plus{' '}
                {disappeared.toLocaleString()} abductions and disappearances and other abuse.{' '}
              </>
            )}
            {earliestYear ? `It goes back to ${earliestYear}. ` : ''}Each case comes from reports by human rights groups, the
            press or witnesses, and is mapped where it happened.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/map"
              className="inline-flex h-11 items-center rounded bg-ink px-5 text-[15px] font-semibold text-paper hover:bg-ink-soft"
            >
              Open the map
            </Link>
            <Link
              to="/cases-index"
              className="inline-flex h-11 items-center rounded border border-ink/25 bg-card px-5 text-[15px] font-semibold text-ink hover:border-ink"
            >
              Browse all cases
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
