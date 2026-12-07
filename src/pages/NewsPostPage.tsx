import { Link, useParams } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { useNewsArticleBySlug, useAllPublishedNews } from '@/hooks/useNewsArticle';
import SEOHead from '@/components/SEOHead';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import ArticleRenderer from '@/components/ArticleRenderer';
import ArticleCover, { articleCaseIds } from '@/components/ArticleCover';
import { firstImage } from '@/lib/articleImages';
import { toast } from '@/components/ui/sonner';
import { formatCaseDate } from '@/lib/caseTypes';

const NewsPostPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const { data: article, isLoading, error } = useNewsArticleBySlug(slug || '');
  const { data: allArticles } = useAllPublishedNews();

  const readTime = (content?: string) => `${Math.max(1, Math.ceil((content || '').split(/\s+/).length / 200))} min read`;

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: article?.title, text: article?.excerpt, url });
      } catch {
        /* user cancelled */
      }
    } else {
      navigator.clipboard?.writeText(url).then(
        () => toast.success('Link copied.'),
        () => toast.error("The link couldn't be copied.")
      );
    }
  };

  const related =
    allArticles?.filter((a) => a.id !== article?.id && a.category === article?.category).slice(0, 3) || [];

  if (isLoading) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteHeader />
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6" aria-busy="true">
          <div className="h-12 w-3/4 animate-pulse rounded bg-line" />
          <div className="mt-8 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-4 animate-pulse rounded bg-line/70" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteHeader />
        <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
          <h1 className="text-2xl font-bold font-narrow">This article isn't available</h1>
          <p className="mt-2 text-ink-muted">The link may be mistyped, or the article may have been unpublished.</p>
          <Link to="/news" className="mt-6 inline-block font-semibold underline underline-offset-4">
            See all news
          </Link>
        </div>
      </div>
    );
  }

  const articleStructuredData = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": article.title,
    "description": article.excerpt || article.content?.substring(0, 160),
    "author": {
      "@type": "Organization",
      "name": article.author
    },
    "publisher": {
      "@type": "Organization",
      "name": "PoliceBrutalityTracker",
      "logo": {
        "@type": "ImageObject",
        "url": "https://policebrutalitytracker.co.ke/icon-512.png"
      }
    },
    "datePublished": article.published_at || article.created_at,
    "dateModified": article.updated_at,
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `https://policebrutalitytracker.co.ke/news/${slug}`
    },
    "url": `https://policebrutalitytracker.co.ke/news/${slug}`,
    "keywords": article.tags?.join(', ') || 'police brutality, Kenya, human rights',
    "articleSection": article.category || 'News',
    "wordCount": article.content?.split(/\s+/).length || 0,
    "inLanguage": "en"
  };

  const breadcrumbData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://policebrutalitytracker.co.ke" },
      { "@type": "ListItem", "position": 2, "name": "News", "item": "https://policebrutalitytracker.co.ke/news" },
      { "@type": "ListItem", "position": 3, "name": article.title, "item": `https://policebrutalitytracker.co.ke/news/${slug}` }
    ]
  };

  return (
    <>
      <SEOHead
        title={`${article.title} | PoliceBrutalityTracker`}
        description={article.excerpt || article.content?.substring(0, 155) + '...'}
        keywords={article.tags?.join(', ') || `${article.category}, police brutality Kenya, human rights`}
        url={`https://policebrutalitytracker.co.ke/news/${slug}`}
        type="article"
        structuredData={[articleStructuredData, breadcrumbData]}
      />

      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
          <article className="mx-auto max-w-[44rem]">
            <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
              <Link to="/news" className="hover:text-ink hover:underline">
                News
              </Link>
              {article.category && (
                <>
                  <span aria-hidden="true"> / </span>
                  {article.category}
                </>
              )}
            </nav>
            <header className="mb-10 border-b border-line pb-6">
              <h1 className="text-4xl font-bold leading-[1.06] tracking-tight font-narrow text-balance sm:text-5xl">
                {article.title}
              </h1>
              {article.excerpt && <p className="mt-4 font-serif text-xl leading-relaxed text-ink-muted">{article.excerpt}</p>}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
                <p>
                  {article.author} <span aria-hidden="true">/</span> {formatCaseDate(article.published_at || article.created_at)}{' '}
                  <span aria-hidden="true">/</span> {readTime(article.content)}
                  {article.isAiGenerated && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-xs">Written with AI assistance</span>}
                </p>
                <button onClick={handleShare} className="inline-flex items-center gap-1.5 font-semibold text-ink hover:underline">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  Share
                </button>
              </div>
            </header>

            {!firstImage(article.content) && (
              <figure className="mb-10">
                <ArticleCover article={article} />
                <figcaption className="mt-2 font-sans text-sm leading-snug text-ink-muted">
                  {articleCaseIds(article).length > 0
                    ? 'Where the cases in this article happened. Faint dots are other deaths on record.'
                    : 'Deaths involving police on record across Kenya.'}
                </figcaption>
              </figure>
            )}
            <ArticleRenderer content={article.content || ''} />
          </article>

          {related.length > 0 && (
            <aside aria-labelledby="related-heading" className="mx-auto mt-16 max-w-7xl border-t-2 border-ink pt-6">
              <h2 id="related-heading" className="text-xl font-bold font-narrow">
                More on {article.category?.toLowerCase() || 'this'}
              </h2>
              <ul className="mt-4 grid gap-8 md:grid-cols-3">
                {related.map((r) => (
                  <li key={r.id}>
                    <p className="text-sm text-ink-muted">{formatCaseDate(r.published_at || r.created_at, 'short')}</p>
                    <Link to={`/news/${r.id}`} className="mt-1 block text-lg font-bold leading-snug font-narrow hover:underline">
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </main>
        <SiteFooter />
      </div>
    </>
  );
};

export default NewsPostPage;
