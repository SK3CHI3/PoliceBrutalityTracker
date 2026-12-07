import { Link, useParams } from 'react-router-dom';
import { useCase } from '@/hooks/useCases';
import SEOHead from '@/components/SEOHead';
import SiteHeader from '@/components/SiteHeader';
import { CaseBody, CaseHeading } from '@/components/CaseDetail';
import { caseTypeLabel, displayName } from '@/lib/caseTypes';

const CasePage = () => {
  const { id } = useParams<{ id: string }>();
  const { data: caseData, isLoading, error } = useCase(id || '');

  if (isLoading) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteHeader />
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6" aria-busy="true">
          <div className="h-4 w-40 animate-pulse rounded bg-line" />
          <div className="mt-4 h-10 w-2/3 animate-pulse rounded bg-line" />
          <div className="mt-8 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-4 animate-pulse rounded bg-line" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteHeader />
        <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
          <h1 className="text-2xl font-bold font-narrow">This case isn't in the database</h1>
          <p className="mt-2 text-ink-muted">The link may be mistyped, or the case may have been removed after review.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/cases-index" className="h-10 rounded bg-ink px-4 text-sm font-semibold leading-10 text-paper hover:bg-ink-soft">
              Browse all cases
            </Link>
            <Link to="/map" className="h-10 rounded border border-line bg-card px-4 text-sm font-semibold leading-10 hover:bg-secondary">
              Open the map
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Generate structured data for AI
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": `Police Brutality Case: ${caseData.victimName}`,
    "description": caseData.description,
    "datePublished": caseData.date,
    "author": {
      "@type": "Organization",
      "name": "PoliceBrutalityTracker"
    },
    "publisher": {
      "@type": "Organization",
      "name": "PoliceBrutalityTracker",
      "logo": {
        "@type": "ImageObject",
        "url": "https://policebrutalitytracker.co.ke/icon-512.png"
      }
    },
    "location": {
      "@type": "Place",
      "name": caseData.location,
      "address": {
        "@type": "PostalAddress",
        "addressLocality": caseData.location,
        "addressRegion": caseData.county,
        "addressCountry": "KE"
      },
      "geo": {
        "@type": "GeoCoordinates",
        "latitude": caseData.coordinates[0],
        "longitude": caseData.coordinates[1]
      }
    },
    "about": {
      "@type": "Event",
      "name": `Police brutality incident involving ${caseData.victimName}`,
      "startDate": caseData.date,
      "location": {
        "@type": "Place",
        "name": caseData.location
      }
    }
  };

  const name = displayName(caseData.victimName);

  return (
    <>
      <SEOHead
        title={`${name}: ${caseTypeLabel(caseData.type)} in ${caseData.county || 'Kenya'} | PoliceBrutalityTracker`}
        description={`${caseTypeLabel(caseData.type)} involving police in ${caseData.county || 'Kenya'}. ${(caseData.description || '').substring(0, 150)}`}
        keywords={`police brutality, ${caseData.county}, ${name}, Kenya, human rights, ${caseData.type}`}
        url={`https://policebrutalitytracker.co.ke/case/${caseData.id}`}
      />
      <script type="application/ld+json">{JSON.stringify(structuredData)}</script>

      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
          <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
            <Link to="/cases-index" className="hover:text-ink hover:underline">
              Cases
            </Link>
            <span aria-hidden="true"> / </span>
            <span>{caseData.county || 'Kenya'}</span>
          </nav>
          <article>
            <header className="mb-8 border-b border-line pb-6">
              <CaseHeading c={caseData} as="h1" />
            </header>
            <CaseBody c={caseData} onOwnPage />
          </article>
        </main>
      </div>
    </>
  );
};

export default CasePage;
