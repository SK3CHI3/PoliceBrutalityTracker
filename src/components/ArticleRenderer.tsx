import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { parseImage } from '@/lib/articleImages';

/**
 * Renders article bodies written in a small subset of Markdown:
 * - Headings (#, ##, ###), paragraphs, lists (- or 1.), quotes (>), rules (---)
 * - Images on their own line: ![caption](url)
 * - Inline: **bold**, *italic*, [text](url) and bare https:// links
 * - A "Sources" heading turns the rest of the article into a compact source list
 * Nothing is rendered as raw HTML.
 */

type Block =
  | { kind: 'h1' | 'h2' | 'h3'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'img'; alt: string; src: string }
  | { kind: 'hr' };

const UL = /^[-*]\s+/;
const OL = /^\d+[.)]\s+/;

function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'p', text: para.join(' ') });
    para = [];
  };
  // A blank line ends a list or quote, so the next item starts a new one
  let gap = false;
  const last = () => (gap ? undefined : blocks[blocks.length - 1]);

  for (const raw of content.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      gap = true;
      continue;
    }
    const img = parseImage(line);
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (img) {
      flushPara();
      blocks.push({ kind: 'img', ...img });
    } else if (heading) {
      flushPara();
      blocks.push({ kind: `h${heading[1].length}` as 'h1' | 'h2' | 'h3', text: heading[2] });
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushPara();
      blocks.push({ kind: 'hr' });
    } else if (UL.test(line) || OL.test(line)) {
      flushPara();
      const kind = UL.test(line) ? 'ul' : 'ol';
      const item = line.replace(kind === 'ul' ? UL : OL, '');
      const prev = last();
      if (prev && prev.kind === kind) prev.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (line.startsWith('>')) {
      flushPara();
      const text = line.replace(/^>\s?/, '');
      const prev = last();
      if (prev && prev.kind === 'quote') prev.lines.push(text);
      else blocks.push({ kind: 'quote', lines: [text] });
    } else {
      // A line straight after a list item continues that item
      const prev = last();
      if (!para.length && prev && (prev.kind === 'ul' || prev.kind === 'ol')) {
        prev.items[prev.items.length - 1] += ` ${line}`;
      } else {
        para.push(line);
      }
    }
    gap = false;
  }
  flushPara();
  return blocks;
}

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|(?<![\w*])[*_]([^*_]+)[*_](?![\w*])|(https?:\/\/[^\s)<]+[^\s)<.,;:!?'"])/g;

const isSafeHref = (href: string) => href.startsWith('/') || /^https?:\/\//.test(href) || href.startsWith('mailto:');

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

function renderLink(text: ReactNode, href: string, key: string) {
  const cls = 'font-medium text-ink underline decoration-ink/30 underline-offset-[3px] hover:decoration-ink';
  if (href.startsWith('/')) {
    return (
      <Link key={key} to={href} className={cls}>
        {text}
      </Link>
    );
  }
  return (
    <a key={key} href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {text}
    </a>
  );
}

function renderInline(text: string, keyPrefix = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  let lastIndex = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > lastIndex) out.push(text.slice(lastIndex, idx));
    const key = `${keyPrefix}-${n++}`;
    const [whole, linkText, href, bold, italic, bare] = m;
    if (linkText !== undefined && href !== undefined) {
      out.push(isSafeHref(href) ? renderLink(renderInline(linkText, key), href, key) : linkText);
    } else if (bold !== undefined) {
      out.push(
        <strong key={key} className="font-semibold">
          {renderInline(bold, key)}
        </strong>
      );
    } else if (italic !== undefined) {
      out.push(<em key={key}>{renderInline(italic, key)}</em>);
    } else if (bare !== undefined) {
      out.push(renderLink(hostOf(bare), bare, key));
    } else {
      out.push(whole);
    }
    lastIndex = idx + whole.length;
  }
  if (lastIndex < text.length) out.push(text.slice(lastIndex));
  return out;
}

const isSourcesHeading = (text: string) => /^(sources?|references|where this comes from)\b/i.test(text.trim());

interface ArticleRendererProps {
  content: string;
}

const ArticleRenderer = ({ content }: ArticleRendererProps) => {
  const blocks = parseBlocks(content || '');
  let inSources = false;
  let leadDone = false;

  return (
    <div className="article-body font-serif text-ink">
      {blocks.map((b, i) => {
        const key = `b${i}`;
        switch (b.kind) {
          case 'h1':
          case 'h2':
          case 'h3': {
            inSources = isSourcesHeading(b.text);
            if (inSources) {
              return (
                <h2 key={key} className="mb-3 mt-14 border-t border-line pt-6 font-sans text-sm font-semibold text-ink-muted">
                  {renderInline(b.text, key)}
                </h2>
              );
            }
            const Tag = b.kind;
            const cls =
              b.kind === 'h3'
                ? 'mb-2 mt-8 font-sans text-xl font-semibold leading-snug'
                : 'mb-3 mt-12 font-sans text-2xl font-bold leading-tight tracking-tight font-narrow sm:text-[1.75rem]';
            return (
              <Tag key={key} className={cls}>
                {renderInline(b.text, key)}
              </Tag>
            );
          }
          case 'img':
            return (
              <figure key={key} className="my-10">
                <img src={b.src} alt={b.alt} loading="lazy" className="w-full rounded border border-line bg-paper" />
                {b.alt && <figcaption className="mt-2 font-sans text-sm leading-snug text-ink-muted">{b.alt}</figcaption>}
              </figure>
            );
          case 'hr':
            return <hr key={key} className="mx-auto my-12 w-16 border-t-2 border-ink/20" />;
          case 'quote': {
            // A final line starting with a dash is the attribution
            const lines = [...b.lines];
            const cite = lines.length > 1 && /^[—–-]\s*/.test(lines[lines.length - 1]) ? lines.pop()!.replace(/^[—–-]\s*/, '') : null;
            return (
              <blockquote key={key} className="my-10 border-l-[3px] border-ink pl-6">
                <p className="text-[1.375rem] leading-[1.5] text-ink">{renderInline(lines.join(' '), key)}</p>
                {cite && <footer className="mt-3 font-sans text-sm text-ink-muted">{renderInline(cite, `${key}c`)}</footer>}
              </blockquote>
            );
          }
          case 'ul':
          case 'ol': {
            const Tag = b.kind;
            const listCls = b.kind === 'ul' ? 'list-disc' : 'list-decimal';
            if (inSources) {
              return (
                <Tag key={key} className={`${listCls} mb-4 space-y-1.5 pl-5 font-sans text-sm leading-relaxed text-ink-muted marker:text-ink-muted/60`}>
                  {b.items.map((item, j) => (
                    <li key={j} className="break-words">
                      {renderInline(item, `${key}-${j}`)}
                    </li>
                  ))}
                </Tag>
              );
            }
            return (
              <Tag key={key} className={`${listCls} mb-7 space-y-2.5 pl-6 text-[1.125rem] leading-[1.7] marker:text-ink-muted`}>
                {b.items.map((item, j) => (
                  <li key={j} className="pl-1">
                    {renderInline(item, `${key}-${j}`)}
                  </li>
                ))}
              </Tag>
            );
          }
          case 'p': {
            if (inSources) {
              return (
                <p key={key} className="mb-3 break-words font-sans text-sm leading-relaxed text-ink-muted">
                  {renderInline(b.text, key)}
                </p>
              );
            }
            const isLead = !leadDone;
            leadDone = true;
            return (
              <p
                key={key}
                className={isLead ? 'mb-7 text-[1.3125rem] leading-[1.65] text-ink' : 'mb-6 text-[1.125rem] leading-[1.8]'}
              >
                {renderInline(b.text, key)}
              </p>
            );
          }
          default:
            return <Fragment key={key} />;
        }
      })}
    </div>
  );
};

export default ArticleRenderer;
