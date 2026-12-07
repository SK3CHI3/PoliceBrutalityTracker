import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Menu, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCaseDate, formatPlace, hasRealName } from '@/lib/caseTypes';

const SubmitCaseModal = lazy(() => import('@/components/SubmitCaseModal'));

const NAV = [
  { to: '/map', label: 'Map', hint: 'Every case, where it happened' },
  { to: '/cases-index', label: 'Cases', hint: 'The full register, year by year' },
  { to: '/news', label: 'News', hint: 'Reporting and updates' },
  { to: '/#about', label: 'About', hint: 'Who we are and how we count' },
];

/** Kenya's outline, drawn from the same boundary data as the map. */
export function KenyaMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M6.4 0.7L7.6 0.9L7.5 2.1L8.0 2.8L10.1 2.9L12.4 4.6L15.5 4.9L18.1 3.1L19.0 3.9L20.5 3.8L18.6 6.3L18.6 14.1L19.8 15.9L19.2 16.6L18.1 16.5L18.4 17.1L17.4 17.7L16.8 18.1L17.0 18.7L15.5 21.8L14.7 22.3L11.3 19.9L11.2 18.7L3.5 14.5L3.4 12.1L5.3 9.6L5.8 8.2L4.6 4.5L3.6 3.3L6.4 0.7Z"
        fill="currentColor"
        strokeLinejoin="round"
      />
      {/* Nairobi, where most cases are recorded */}
      <circle cx="9.6" cy="15.1" r="2.1" fill="#C0262D" stroke="#EEF0EF" strokeWidth="1" />
    </svg>
  );
}

interface LatestDeath {
  id: string;
  name: string;
  county: string | null;
  date: string;
}

/** The most recent death on record: one small row, fetched by the header itself and kept fresh. */
function useLatestDeath(): LatestDeath | null {
  const { data } = useQuery({
    queryKey: ['latestDeath'],
    queryFn: async (): Promise<LatestDeath | null> => {
      const { data, error } = await supabase
        .from('cases')
        .select('id, victim_name, county, incident_date')
        .eq('case_type', 'death')
        .not('incident_date', 'is', null)
        .order('incident_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        id: data.id,
        name: hasRealName(data.victim_name) ? data.victim_name.trim() : 'Name not published',
        county: data.county,
        date: data.incident_date,
      };
    },
    staleTime: 2 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
  return data ?? null;
}

interface SiteHeaderProps {
  /** Pinned, full-bleed variant for the map page */
  variant?: 'page' | 'app';
  /** Optional slot shown before the report button (e.g. the map's filter toggle) */
  extra?: React.ReactNode;
}

const SiteHeader = ({ variant = 'page', extra }: SiteHeaderProps) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const latest = useLatestDeath();

  // Close the menu when the page changes
  useEffect(() => setMenuOpen(false), [location.pathname, location.hash]);

  useEffect(() => {
    if (variant !== 'page') return;
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [variant]);

  // Mobile menu: Escape closes it, and the page behind doesn't scroll
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  const isActive = (to: string) =>
    to.startsWith('/#') ? false : location.pathname === to || location.pathname.startsWith(`${to}/`) ||
      (to === '/cases-index' && location.pathname.startsWith('/case/'));

  const height = variant === 'app' ? 'h-14' : 'h-16';

  return (
    <>
      <header
        className={`z-40 w-full border-b bg-paper/95 backdrop-blur transition-shadow ${
          variant === 'page' ? 'sticky top-0' : 'relative shrink-0'
        } ${scrolled || menuOpen ? 'border-line shadow-[0_6px_20px_-14px_rgba(24,34,58,0.45)]' : 'border-line'}`}
      >
        <div className={`mx-auto flex ${height} items-stretch gap-4 px-4 sm:px-6 ${variant === 'page' ? 'max-w-7xl lg:px-8' : ''}`}>
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 self-center rounded focus-visible:outline-offset-4"
            aria-label="Police Brutality Tracker, home"
          >
            <KenyaMark className="h-8 w-8 shrink-0 text-ink" />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate text-[17px] font-extrabold tracking-tight font-condensed text-ink sm:text-lg">
                Police Brutality Tracker
              </span>
              <span className="mt-1 text-xs font-medium text-ink-muted">Kenya</span>
            </span>
          </Link>

          <nav aria-label="Main" className="ml-4 hidden items-stretch gap-1 md:flex lg:ml-8">
            {NAV.map((n) => {
              const active = isActive(n.to);
              const cls = `relative flex items-center px-3 text-[15px] font-semibold transition-colors ${
                active ? 'text-ink' : 'text-ink-muted hover:text-ink'
              }`;
              const bar = (
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-3 -bottom-px h-[3px] rounded-t-sm bg-ink transition-opacity ${
                    active ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              );
              return n.to.startsWith('/#') ? (
                <a key={n.to} href={n.to} className={cls}>
                  {n.label}
                  {bar}
                </a>
              ) : (
                <NavLink key={n.to} to={n.to} className={cls} aria-current={active ? 'page' : undefined}>
                  {n.label}
                  {bar}
                </NavLink>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {latest && variant === 'page' && (
              <Link
                to={`/case/${latest.id}`}
                className="group hidden max-w-[19rem] items-center gap-2.5 border-l border-line pl-4 text-left xl:flex"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-death" aria-hidden="true" />
                <span className="min-w-0 leading-tight">
                  <span className="block text-xs text-ink-muted">Most recent death recorded</span>
                  <span className="block truncate text-sm font-semibold text-ink group-hover:underline underline-offset-2">
                    {latest.name}, {formatPlace(null, latest.county)}
                  </span>
                  <span className="sr-only">, {formatCaseDate(latest.date)}</span>
                </span>
              </Link>
            )}
            {extra}
            <button
              onClick={() => setReportOpen(true)}
              className="hidden h-10 items-center rounded bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft sm:inline-flex"
            >
              Report a case
            </button>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="inline-flex h-10 w-10 items-center justify-center rounded border border-line bg-card text-ink hover:border-ink md:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          id="mobile-menu"
          className="fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-y-auto bg-paper md:hidden"
          style={{ top: variant === 'app' ? '3.5rem' : '4rem' }}
        >
          <nav aria-label="Main" className="flex-1 px-4 pt-2 sm:px-6">
            <ul className="divide-y divide-line border-b border-line">
              {NAV.map((n) => {
                const active = isActive(n.to);
                const inner = (
                  <>
                    <span className={`block text-3xl font-extrabold tracking-tight font-condensed ${active ? 'text-ink' : 'text-ink'}`}>
                      {n.label}
                      {active && <span className="ml-2 align-middle text-sm font-medium text-ink-muted">You're here</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-muted">{n.hint}</span>
                  </>
                );
                return (
                  <li key={n.to}>
                    {n.to.startsWith('/#') ? (
                      <a href={n.to} onClick={() => setMenuOpen(false)} className="block py-4">
                        {inner}
                      </a>
                    ) : (
                      <Link to={n.to} onClick={() => setMenuOpen(false)} className="block py-4">
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>

            {latest && (
              <Link to={`/case/${latest.id}`} onClick={() => setMenuOpen(false)} className="mt-5 flex items-start gap-2.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-death" aria-hidden="true" />
                <span className="leading-snug">
                  <span className="block text-xs text-ink-muted">Most recent death recorded</span>
                  <span className="block font-semibold text-ink">
                    {latest.name}, {formatPlace(null, latest.county)}
                  </span>
                  <span className="block text-sm text-ink-muted">{formatCaseDate(latest.date)}</span>
                </span>
              </Link>
            )}
          </nav>

          <div className="sticky bottom-0 border-t border-line bg-paper px-4 py-4 sm:px-6">
            <button
              onClick={() => {
                setMenuOpen(false);
                setReportOpen(true);
              }}
              className="h-12 w-full rounded bg-ink text-base font-semibold text-paper"
            >
              Report a case
            </button>
            <p className="mt-2 text-center text-xs text-ink-muted">You can report without giving your name.</p>
          </div>
        </div>
      )}

      {reportOpen && (
        <Suspense fallback={null}>
          <SubmitCaseModal onClose={() => setReportOpen(false)} />
        </Suspense>
      )}
    </>
  );
};

export default SiteHeader;
