import { lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCases } from '@/hooks/useCases';
import { useVisitorTracking } from '@/hooks/useVisitorTracking';
import { useRecentNews } from '@/hooks/useNews';
import SEOHead from '@/components/SEOHead';
import StructuredData from '@/components/StructuredData';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import HeroSection from '@/components/home/HeroSection';
import NewsSection from '@/components/home/NewsSection';
import MapCTA from '@/components/home/MapCTA';
import SectionHeading from '@/components/home/SectionHeading';

// Charts are heavy — keep them out of the initial bundle
const LazyDataModules = lazy(() => import('@/components/home/DataModules'));

const DataModulesFallback = () => (
  <section className="px-4 py-20 sm:px-6 lg:px-8" aria-busy="true">
    <div className="mx-auto max-w-7xl">
      <div className="mb-10 h-10 w-2/3 animate-pulse rounded bg-line" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-[380px] animate-pulse rounded-md bg-line/60" />
        ))}
      </div>
    </div>
  </section>
);

const SOURCES = [
  {
    title: 'Human rights organisations',
    body: 'Case lists and investigations published by groups such as Missing Voices and the Kenya Human Rights Commission.',
  },
  {
    title: 'News reports and court records',
    body: 'Reporting from Kenyan media, and public court filings where cases reach the courts.',
  },
  {
    title: 'People who were there',
    body: 'Reports sent through this site. Each one is reviewed before it is published, and readers can confirm cases they know about.',
  },
];

const Home = () => {
  useVisitorTracking();
  const navigate = useNavigate();
  const { data: cases, isLoading } = useCases();
  const { data: newsArticles, isLoading: articlesLoading } = useRecentNews(3);

  return (
    <>
      <SEOHead
        title="PoliceBrutalityTracker: documented police killings and abuse in Kenya"
        description="Every documented case of police killings, disappearances and abuse in Kenya, mapped and searchable. Compiled from human rights groups, the press and witnesses."
        keywords="police brutality, Kenya, police killings, enforced disappearances, human rights, map, cases"
        url="https://policebrutalitytracker.co.ke"
      />
      <StructuredData cases={cases || []} pageType="home" />

      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />

        <main>
          <HeroSection cases={cases} isLoading={isLoading} />

          <Suspense fallback={<DataModulesFallback />}>
            <LazyDataModules cases={cases} isLoading={isLoading} />
          </Suspense>

          <MapCTA cases={cases} isLoading={isLoading} />

          <NewsSection
            articles={newsArticles}
            isLoading={articlesLoading}
            onArticleClick={(a) => navigate(`/news/${a.id}`)}
          />

          <section id="about" aria-labelledby="about-heading" className="border-t border-line bg-card px-4 py-20 sm:px-6 lg:px-8">
            <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
              <div>
                <SectionHeading id="about-heading" title="Why this exists" />
                <div className="prose-testimony space-y-5 text-ink">
                  <p>
                    When police kill or disappear someone in Kenya, the record is scattered across press reports, human
                    rights databases and court files. Families and journalists have to piece it together again for every case.
                  </p>
                  <p>
                    This project keeps those records in one place, so anyone can see where it happens, how often, and to whom.
                    The data is public. We don't sell it or claim ownership of it.
                  </p>
                </div>
                <Link
                  to="/map"
                  className="mt-8 inline-flex h-11 items-center rounded bg-ink px-5 text-[15px] font-semibold text-paper hover:bg-ink-soft"
                >
                  Open the map
                </Link>
              </div>

              <div>
                <h3 className="mb-4 text-lg font-bold">Where the cases come from</h3>
                <dl className="divide-y divide-line border-y border-line">
                  {SOURCES.map((s) => (
                    <div key={s.title} className="py-4">
                      <dt className="font-semibold">{s.title}</dt>
                      <dd className="mt-1 text-[15px] leading-relaxed text-ink-muted">{s.body}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-sm text-ink-muted">
                  Figures on this site are counted live from the case database, so they change as new cases are added.
                </p>
              </div>
            </div>
          </section>
        </main>

        <SiteFooter cases={cases} />
      </div>
    </>
  );
};

export default Home;
