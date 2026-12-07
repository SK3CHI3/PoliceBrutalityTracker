import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Case } from '@/types';
import { formatCaseDate } from '@/lib/caseTypes';
import KenyaMark from '@/components/KenyaMark';

const SiteFooter = ({ cases }: { cases?: Case[] }) => {
  const lastUpdated = useMemo(() => {
    let latest = '';
    for (const c of cases || []) {
      const d = c.updated_at || c.created_at || '';
      if (d > latest) latest = d;
    }
    return latest || null;
  }, [cases]);

  return (
    <footer className="bg-ink text-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
        <div>
          <p className="flex items-center gap-2.5 text-lg font-bold font-narrow">
            <KenyaMark className="h-8 w-8 text-paper" dotStroke="#18223A" />
            PoliceBrutalityTracker
          </p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-paper/70">
            A public record of police killings, disappearances and abuse in Kenya.
          </p>
          {lastUpdated && <p className="mt-4 text-sm text-paper/70">Last case added {formatCaseDate(lastUpdated)}</p>}
        </div>
        <nav aria-label="Footer">
          <h2 className="mb-3 text-sm font-semibold text-paper/70">Explore</h2>
          <ul className="space-y-2 text-[15px]">
            <li>
              <Link to="/map" className="hover:underline">
                Map
              </Link>
            </li>
            <li>
              <Link to="/cases-index" className="hover:underline">
                All cases
              </Link>
            </li>
            <li>
              <Link to="/news" className="hover:underline">
                News
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-paper/70">If you're in danger</h2>
          <p className="text-[15px] leading-relaxed text-paper/90">
            This site can't respond to emergencies. If you or someone you know is at risk, contact a legal aid or human
            rights organisation directly.
          </p>
        </div>
      </div>
      <div className="border-t border-paper/15">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-paper/60 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} PoliceBrutalityTracker. Compiled from public sources.
        </p>
      </div>
    </footer>
  );
};

export default SiteFooter;
