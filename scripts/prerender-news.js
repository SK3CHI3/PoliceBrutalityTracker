/**
 * Static HTML for the News section, written after the build.
 *
 * Search engines and AI crawlers (GPTBot, ClaudeBot, PerplexityBot...) mostly
 * read the raw HTML and don't run JavaScript. This writes, into dist/:
 *   - news/<id>/index.html  each published article: title, description, canonical,
 *                           Open Graph, NewsArticle JSON-LD and the full text
 *   - news/index.html       a list of every published article, with links
 *   - news/feed.xml         RSS feed with full article text
 *   - llms.txt              a plain-text guide to the site for AI tools
 *
 * The static content sits inside #root with data-static; src/main.tsx then
 * renders the app over it instead of hydrating.
 *
 * Usage: node scripts/prerender-news.js  (runs after react-snap in `postbuild`)
 */
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
dotenv.config({ path: path.join(ROOT, '.env') });
dotenv.config({ path: path.join(ROOT, '.env.local') });

const SITE = (process.env.SITE_URL || 'https://policebrutalitytracker.org').replace(/\/$/, '');
const SITE_NAME = 'Police Brutality Tracker Kenya';
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

// ------------------------------------------------------------------ helpers

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const dateText = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' }) : '';

const plain = (md) =>
  String(md || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const clip = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

/** Inline Markdown: links, bold, italic, bare URLs. Input is escaped first. */
function inline(text) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
    const h = href.replace(/&amp;/g, '&');
    const abs = h.startsWith('/') ? SITE + h : h;
    return /^https?:\/\//.test(abs) ? `<a href="${esc(abs)}">${t}</a>` : t;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\w*])[*_]([^*_]+)[*_](?![\w*])/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?'"])/g, (_, pre, u) => `${pre}<a href="${u}">${u}</a>`);
  return s;
}

/** The subset of Markdown the site's ArticleRenderer supports. */
function markdownToHtml(md) {
  const out = [];
  let list = null; // { tag, items }
  let quote = [];
  let para = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  const flushQuote = () => {
    if (quote.length) {
      const cite = quote.length > 1 && /^[—–-]\s/.test(quote[quote.length - 1]) ? quote.pop().replace(/^[—–-]\s*/, '') : '';
      out.push(`<blockquote><p>${inline(quote.join(' '))}</p>${cite ? `<footer>— ${inline(cite)}</footer>` : ''}</blockquote>`);
    }
    quote = [];
  };
  const flushAll = () => {
    flushPara();
    flushList();
    flushQuote();
  };

  for (const raw of String(md || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flushAll();
      continue;
    }
    let m;
    if ((m = line.match(/^(#{2,3})\s+(.*)$/))) {
      flushAll();
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushAll();
      out.push('<hr>');
    } else if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
      flushAll();
      const src = m[2].startsWith('/') ? SITE + m[2] : m[2];
      out.push(`<figure><img src="${esc(src)}" alt="${esc(m[1])}" loading="lazy"><figcaption>${esc(m[1])}</figcaption></figure>`);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flushPara();
      flushList();
      quote.push(m[1]);
    } else if ((m = line.match(/^[-*]\s+(.*)$/)) || (m = line.match(/^\d+[.)]\s+(.*)$/))) {
      flushPara();
      flushQuote();
      const tag = /^\d/.test(line) ? 'ol' : 'ul';
      if (list && list.tag !== tag) flushList();
      if (!list) list = { tag, items: [] };
      list.items.push(m[1]);
    } else {
      flushList();
      flushQuote();
      para.push(line);
    }
  }
  flushAll();
  return out.join('\n');
}

// ------------------------------------------------------------------ page shell

function readTemplate() {
  for (const f of ['200.html', 'index.html']) {
    const p = path.join(DIST, f);
    if (fs.existsSync(p)) {
      const html = fs.readFileSync(p, 'utf8');
      if (/<div id="root"><\/div>/.test(html)) return html;
    }
  }
  throw new Error('No empty HTML shell (dist/200.html or dist/index.html) found. Run vite build first.');
}

/** Replace the shell's head tags with the page's own, and put content in #root. */
function page(template, { title, description, canonical, type = 'website', jsonLd, published, modified, body }) {
  let h = template;
  const set = (re, tag) => {
    h = re.test(h) ? h.replace(re, tag) : h.replace('</head>', `    ${tag}\n  </head>`);
  };
  set(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  set(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}" />`);
  set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(canonical)}" />`);
  set(/<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${type}" />`);
  set(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(canonical)}" />`);
  set(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}" />`);
  set(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}" />`);
  set(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(title)}" />`);
  set(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(description)}" />`);
  if (published) set(/<meta property="article:published_time"[^>]*>/, `<meta property="article:published_time" content="${published}" />`);
  if (modified) set(/<meta property="article:modified_time"[^>]*>/, `<meta property="article:modified_time" content="${modified}" />`);
  // Site-wide JSON-LD in the shell describes the home page; replace it with this page's
  h = h.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
  const extra = [
    `<link rel="alternate" type="application/rss+xml" title="${esc(SITE_NAME)}: News" href="${SITE}/news/feed.xml" />`,
    ...(jsonLd ? [`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`] : []),
  ];
  if (!h.includes('application/rss+xml')) h = h.replace('</head>', `    ${extra[0]}\n  </head>`);
  if (extra[1]) h = h.replace('</head>', `    ${extra[1]}\n  </head>`);
  return h.replace('<div id="root"></div>', `<div id="root" data-static="true">${body}</div>`);
}

const chrome = (inner) => `
<style>[data-static] main h2{font-size:1.6rem;font-weight:700;margin:2.2rem 0 .6rem;line-height:1.2}[data-static] main h3{font-size:1.25rem;font-weight:700;margin:1.6rem 0 .4rem}[data-static] main p,[data-static] main ul,[data-static] main ol,[data-static] main blockquote{margin-top:1rem}[data-static] main ul{list-style:disc;padding-left:1.4rem}[data-static] main ol{list-style:decimal;padding-left:1.4rem}[data-static] main blockquote{border-left:3px solid #C0262D;padding-left:1rem}[data-static] main a{text-decoration:underline}[data-static] main hr{margin:2rem 0}</style>
<header class="border-b border-line bg-paper"><div class="mx-auto flex max-w-7xl items-center gap-6 px-4 py-4 sm:px-6 lg:px-8">
<a href="/" class="font-bold font-narrow text-ink">Police Brutality Tracker Kenya</a>
<nav aria-label="Main" class="flex gap-4 text-sm"><a href="/map">Map</a> <a href="/cases-index">Cases</a> <a href="/news">News</a></nav>
</div></header>
<main class="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6 text-ink">${inner}</main>`;

const PUBLISHER = {
  '@type': 'Organization',
  name: SITE_NAME,
  url: SITE,
  logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png`, width: 512, height: 512 },
};

// ------------------------------------------------------------------ main

async function main() {
  if (!url || !key) {
    console.warn('⚠️  prerender-news: Supabase credentials not found; skipping.');
    return;
  }
  const supabase = createClient(url, key);
  const { data, error } = await supabase
    .from('news_articles')
    .select('id, title, summary, body, category, published_at, created_at, updated_at')
    .eq('published', true)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('⚠️  prerender-news: could not load articles:', error.message);
    return;
  }
  const articles = data || [];
  const template = readTemplate();

  for (const a of articles) {
    const canonical = `${SITE}/news/${a.id}`;
    const published = a.published_at || a.created_at;
    const description = clip(a.summary?.trim() || plain(a.body), 160);
    const html = page(template, {
      title: `${a.title} | ${SITE_NAME}`,
      description,
      canonical,
      type: 'article',
      published,
      modified: a.updated_at,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: clip(a.title, 110),
        description,
        datePublished: published,
        dateModified: a.updated_at || published,
        articleSection: a.category || 'News',
        inLanguage: 'en-KE',
        isAccessibleForFree: true,
        image: [`${SITE}/og-image.png`],
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        author: { '@type': 'Organization', name: SITE_NAME, url: SITE },
        publisher: PUBLISHER,
      },
      body: chrome(`
<article>
<p class="text-sm text-ink-muted">${esc(a.category || 'News')} / <time datetime="${esc(published)}">${dateText(published)}</time></p>
<h1 class="mt-2 text-4xl font-bold leading-tight font-narrow">${esc(a.title)}</h1>
${a.summary ? `<p class="mt-4 font-serif text-xl text-ink-muted">${esc(a.summary)}</p>` : ''}
<div class="mt-8 font-serif text-lg leading-relaxed">
${markdownToHtml(a.body)}
</div>
</article>
<p class="mt-12"><a href="/news">More news</a></p>`),
    });
    const dir = path.join(DIST, 'news', a.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
  }

  // News index: every article, so crawlers can find them all
  const list = articles
    .map((a) => {
      const d = a.published_at || a.created_at;
      return `<li class="border-t border-line py-4"><p class="text-sm text-ink-muted">${esc(a.category || 'News')} / <time datetime="${esc(d)}">${dateText(d)}</time></p>
<h2 class="mt-1 text-xl font-bold font-narrow"><a href="/news/${a.id}">${esc(a.title)}</a></h2>
${a.summary ? `<p class="mt-1 font-serif text-ink-muted">${esc(a.summary)}</p>` : ''}</li>`;
    })
    .join('\n');
  fs.mkdirSync(path.join(DIST, 'news'), { recursive: true });
  fs.writeFileSync(
    path.join(DIST, 'news', 'index.html'),
    page(template, {
      title: `News and analysis | ${SITE_NAME}`,
      description: 'News, case reports and weekly briefs on police killings, disappearances and abuse in Kenya.',
      canonical: `${SITE}/news`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `${SITE_NAME}: News`,
        url: `${SITE}/news`,
        publisher: PUBLISHER,
        hasPart: articles.slice(0, 50).map((a) => ({
          '@type': 'NewsArticle',
          headline: clip(a.title, 110),
          url: `${SITE}/news/${a.id}`,
          datePublished: a.published_at || a.created_at,
        })),
      },
      body: chrome(`<h1 class="text-4xl font-bold font-narrow">News</h1>
<p class="mt-2 text-lg text-ink-muted">Reporting and analysis on police conduct in Kenya.</p>
<ul class="mt-8">${list}</ul>`),
    })
  );

  // RSS feed with full text
  const rssItems = articles
    .slice(0, 50)
    .map((a) => {
      const d = new Date(a.published_at || a.created_at).toUTCString();
      return `  <item>
    <title>${esc(a.title)}</title>
    <link>${SITE}/news/${a.id}</link>
    <guid isPermaLink="true">${SITE}/news/${a.id}</guid>
    <pubDate>${d}</pubDate>
    <category>${esc(a.category || 'News')}</category>
    <description>${esc(a.summary || clip(plain(a.body), 300))}</description>
    <content:encoded><![CDATA[${markdownToHtml(a.body).replace(/]]>/g, ']]]]><![CDATA[>')}]]></content:encoded>
  </item>`;
    })
    .join('\n');
  fs.writeFileSync(
    path.join(DIST, 'news', 'feed.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${esc(SITE_NAME)}: News</title>
  <link>${SITE}/news</link>
  <atom:link href="${SITE}/news/feed.xml" rel="self" type="application/rss+xml" />
  <description>News, case reports and weekly briefs on police killings, disappearances and abuse in Kenya.</description>
  <language>en-KE</language>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${rssItems}
</channel>
</rss>
`
  );

  // llms.txt: a short guide for AI tools (https://llmstxt.org)
  fs.writeFileSync(
    path.join(DIST, 'llms.txt'),
    `# ${SITE_NAME}

> A public record of killings, enforced disappearances, abductions and abuse by police and other state security agents in Kenya. Each case is compiled from human rights organisations (KNCHR, IPOA, Missing Voices, Amnesty, HRW), the press and witnesses, and is mapped where it happened.

Cite the case page or article URL when using this material. Cases marked "unconfirmed" come from a single source.

## Main pages
- [Map of every case](${SITE}/map): all cases on a map of Kenya, filterable by county, type and date
- [Case register](${SITE}/cases-index): every case, year by year, with links to each case page (${SITE}/case/{id})
- [News](${SITE}/news): weekly briefs, case reports and analysis
- [News RSS feed](${SITE}/news/feed.xml): full text of recent articles
- [Sitemap](${SITE}/sitemap.xml)

## Recent articles
${articles
  .slice(0, 30)
  .map((a) => `- [${a.title.replace(/[[\]]/g, '')}](${SITE}/news/${a.id}): ${clip(a.summary?.trim() || plain(a.body), 160)}`)
  .join('\n')}
`
  );

  console.log(`✅ prerender-news: ${articles.length} article pages, news index, feed.xml and llms.txt written`);
}

main().catch((e) => {
  // Never fail the deploy over this step
  console.warn('⚠️  prerender-news failed:', e.message);
});
