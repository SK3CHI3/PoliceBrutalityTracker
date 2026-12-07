import { Link } from 'react-router-dom';
import SiteHeader from '@/components/SiteHeader';

const NotFound = () => (
  <div className="min-h-screen bg-paper text-ink">
    <SiteHeader />
    <main className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
      <h1 className="text-3xl font-bold font-narrow">There's no page at this address</h1>
      <p className="mt-3 text-ink-muted">Check the link for typos, or start from one of these.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="inline-flex h-10 items-center rounded bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft">
          Home
        </Link>
        <Link to="/map" className="inline-flex h-10 items-center rounded border border-line bg-card px-4 text-sm font-semibold hover:border-ink">
          Map
        </Link>
        <Link to="/cases-index" className="inline-flex h-10 items-center rounded border border-line bg-card px-4 text-sm font-semibold hover:border-ink">
          All cases
        </Link>
      </div>
    </main>
  </div>
);

export default NotFound;
