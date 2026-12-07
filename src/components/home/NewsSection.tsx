import { Link } from 'react-router-dom';
import { ArticleThumb } from '@/components/ArticleCover';
import SectionHeading from './SectionHeading';
import { formatCaseDate } from '@/lib/caseTypes';

interface NewsArticle {
  id: string | number;
  title: string;
  excerpt?: string;
  content?: string;
  author?: string;
  category?: string;
  slug?: string;
  url?: string;
  published_at?: string;
  created_at?: string;
}

interface NewsSectionProps {
  articles: NewsArticle[] | undefined;
  isLoading: boolean;
  onArticleClick: (article: NewsArticle) => void;
}

export const plainPreview = (a: { excerpt?: string; content?: string }, length = 180) => {
  if (a.excerpt) return a.excerpt;
  const text = (a.content || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, '')}…` : text;
};

const NewsSection = ({ articles, isLoading, onArticleClick }: NewsSectionProps) => (
  <section id="reports" aria-labelledby="news-heading" className="px-4 py-20 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <SectionHeading id="news-heading" title="Latest reporting" subtitle="News and analysis on police conduct in Kenya." />
        <Link to="/news" className="mb-10 shrink-0 text-sm font-semibold underline underline-offset-4 hover:no-underline">
          All news
        </Link>
      </div>

      {isLoading ? (
        <div className="grid gap-8 md:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-3 border-t-2 border-line pt-4">
              <div className="h-3 w-24 animate-pulse rounded bg-line" />
              <div className="h-6 w-5/6 animate-pulse rounded bg-line" />
              <div className="h-14 animate-pulse rounded bg-line/70" />
            </div>
          ))}
        </div>
      ) : articles && articles.length > 0 ? (
        <ul className="grid gap-x-8 gap-y-10 md:grid-cols-3">
          {articles.map((a) => (
            <li key={a.id} className="border-t-2 border-ink pt-4">
              <button onClick={() => onArticleClick(a)} className="mb-3 block w-full" tabIndex={-1} aria-hidden="true">
                <ArticleThumb article={a} />
              </button>
              <p className="text-sm text-ink-muted">
                {a.category || 'News'} <span aria-hidden="true">/</span> {formatCaseDate(a.published_at || a.created_at, 'short')}
              </p>
              <h3 className="mt-2 text-xl font-bold leading-snug font-narrow text-balance">
                <button onClick={() => onArticleClick(a)} className="text-left hover:underline">
                  {a.title}
                </button>
              </h3>
              <p className="mt-2 font-serif text-[15px] leading-relaxed text-ink-muted line-clamp-3">{plainPreview(a)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-6 text-ink-muted">No articles have been published yet.</p>
      )}
    </div>
  </section>
);

export default NewsSection;
