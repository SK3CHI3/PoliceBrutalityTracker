import { Link } from 'react-router-dom';
import { usePublishedNewsPages } from '@/hooks/useNewsArticle';
import SEOHead from '@/components/SEOHead';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { plainPreview } from '@/components/home/NewsSection';
import { ArticleThumb } from '@/components/ArticleCover';
import { formatCaseDate } from '@/lib/caseTypes';

const NewsPage = () => {
  const { data, isLoading, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } =
    usePublishedNewsPages();
  const articles = data?.pages.flatMap((p) => p.articles);
  const [lead, ...rest] = articles || [];

  const newsStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'PoliceBrutalityTracker News',
    description: 'News and analysis on police conduct in Kenya',
    url: 'https://policebrutalitytracker.co.ke/news',
    publisher: {
      '@type': 'Organization',
      name: 'PoliceBrutalityTracker',
      logo: { '@type': 'ImageObject', url: 'https://policebrutalitytracker.co.ke/icon-512.png' },
    },
    hasPart:
      articles?.slice(0, 20).map((a) => ({
        '@type': 'NewsArticle',
        headline: a.title,
        description: a.excerpt,
        datePublished: a.published_at || a.created_at,
        url: `https://policebrutalitytracker.co.ke/news/${a.id}`,
      })) || [],
  };

  return (
    <>
      <SEOHead
        title="News and analysis | PoliceBrutalityTracker"
        description="News, reports and analysis on police killings, disappearances and abuse in Kenya."
        keywords="police brutality Kenya news, human rights news Kenya, police accountability"
        url="https://policebrutalitytracker.co.ke/news"
        structuredData={newsStructuredData}
      />

      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold tracking-tight font-narrow sm:text-5xl">News</h1>
          <p className="mt-2 text-lg text-ink-muted">Reporting and analysis on police conduct in Kenya.</p>

          {error ? (
            <div className="py-16">
              <p className="font-semibold">The articles couldn't be loaded.</p>
              <button onClick={() => refetch()} className="mt-2 text-sm font-semibold underline underline-offset-4">
                Try again
              </button>
            </div>
          ) : isLoading ? (
            <div className="mt-10 space-y-4" aria-busy="true">
              <div className="h-10 w-3/4 animate-pulse rounded bg-line" />
              <div className="h-24 animate-pulse rounded bg-line/70" />
            </div>
          ) : !lead ? (
            <p className="mt-10 border-t border-line pt-6 text-ink-muted">No articles have been published yet.</p>
          ) : (
            <>
              <article className="mt-10 grid gap-8 border-t-2 border-ink pt-6 lg:grid-cols-[1.4fr_1fr]">
                <div>
                  <Link to={`/news/${lead.id}`} className="mb-5 block" tabIndex={-1} aria-hidden="true">
                    <ArticleThumb article={lead} variant="full" />
                  </Link>
                  <p className="text-sm text-ink-muted">
                    {lead.category || 'News'} <span aria-hidden="true">/</span>{' '}
                    {formatCaseDate(lead.published_at || lead.created_at)}
                  </p>
                  <h2 className="mt-2 text-3xl font-bold leading-[1.1] tracking-tight font-narrow text-balance sm:text-[2.6rem]">
                    <Link to={`/news/${lead.id}`} className="hover:underline">
                      {lead.title}
                    </Link>
                  </h2>
                </div>
                <div>
                  <p className="font-serif text-lg leading-relaxed text-ink-muted">{plainPreview(lead, 320)}</p>
                  <Link to={`/news/${lead.id}`} className="mt-4 inline-block font-semibold underline underline-offset-4 hover:no-underline">
                    Read the article
                  </Link>
                </div>
              </article>

              {rest.length > 0 && (
                <ul className="mt-14 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
                  {rest.map((a) => (
                    <li key={a.id} className="border-t border-line pt-4">
                      <Link to={`/news/${a.id}`} className="mb-3 block" tabIndex={-1} aria-hidden="true">
                        <ArticleThumb article={a} />
                      </Link>
                      <p className="text-sm text-ink-muted">
                        {a.category || 'News'} <span aria-hidden="true">/</span> {formatCaseDate(a.published_at || a.created_at, 'short')}
                      </p>
                      <h3 className="mt-2 text-xl font-bold leading-snug font-narrow text-balance">
                        <Link to={`/news/${a.id}`} className="hover:underline">
                          {a.title}
                        </Link>
                      </h3>
                      <p className="mt-2 font-serif text-[15px] leading-relaxed text-ink-muted line-clamp-3">{plainPreview(a)}</p>
                    </li>
                  ))}
                </ul>
              )}

              {(hasNextPage || isFetchNextPageError) && (
                <div className="mt-14 border-t border-line pt-8 text-center">
                  <button
                    type="button"
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                    className="rounded border-2 border-ink px-6 py-3 font-semibold transition-colors hover:bg-ink hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-wait disabled:opacity-60"
                  >
                    {isFetchingNextPage ? 'Loading…' : 'Show more articles'}
                  </button>
                  {isFetchNextPageError && !isFetchingNextPage && (
                    <p className="mt-3 text-sm text-ink-muted">More articles couldn't be loaded. Try again.</p>
                  )}
                </div>
              )}
            </>
          )}
        </main>
        <SiteFooter />
      </div>
    </>
  );
};

export default NewsPage;
