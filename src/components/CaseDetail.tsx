import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink, EyeOff, Link2 } from 'lucide-react';
import { Case } from '@/types';
import { useConfirmCase } from '@/hooks/useConfirmCase';
import { toast } from '@/components/ui/sonner';
import {
  CASE_GROUPS,
  caseGroup,
  caseTypeLabel,
  displayName,
  formatCaseDate,
  formatPlace,
  isApproximateLocation,
} from '@/lib/caseTypes';

const CONFIRMATIONS_NEEDED = 2;

function formatTime(t?: string) {
  if (!t) return null;
  const [h, m] = t.split(':').map((x) => parseInt(x, 10));
  if (isNaN(h)) return null;
  const d = new Date();
  d.setHours(h, isNaN(m) ? 0 : m);
  return d.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** The header of a case file: what happened, to whom, when and where. */
export function CaseHeading({ c, as: Heading = 'h2', id }: { c: Case; as?: 'h1' | 'h2'; id?: string }) {
  const group = caseGroup(c.type);
  const approx = isApproximateLocation(c);
  const time = formatTime(c.time);
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: CASE_GROUPS[group].color }} aria-hidden="true" />
          {caseTypeLabel(c.type)}
        </span>
        <span aria-hidden="true">/</span>
        <span>{c.status === 'confirmed' ? 'Confirmed by our reviewers' : 'Not yet confirmed'}</span>
      </p>
      <Heading id={id} className="mt-2 text-3xl font-bold leading-[1.05] tracking-tight font-narrow text-balance sm:text-[2.6rem]">
        {displayName(c.victimName)}
      </Heading>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-[15px] sm:flex sm:flex-wrap">
        {c.age ? (
          <div className="flex gap-1.5">
            <dt className="text-ink-muted">Age</dt>
            <dd className="font-medium">{c.age}</dd>
          </div>
        ) : null}
        <div className="flex gap-1.5">
          <dt className="text-ink-muted">Date</dt>
          <dd className="font-medium">
            {formatCaseDate(c.date)}
            {time ? `, ${time}` : ''}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-ink-muted">Place</dt>
          <dd className="font-medium">
            {formatPlace(c.location, c.county)}
            {approx && <span className="font-normal text-ink-muted"> (county only)</span>}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Photos({ photos, sensitive }: { photos: string[]; sensitive: boolean }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(!sensitive);
  if (photos.length === 0) return null;
  return (
    <figure className="overflow-hidden rounded-md border border-line bg-ink">
      <div className="relative aspect-[16/10]">
        <img
          src={photos[index]}
          alt={`Photo ${index + 1} of ${photos.length} for this case`}
          className={`h-full w-full object-contain ${revealed ? '' : 'scale-110 blur-2xl'}`}
        />
        {!revealed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/60 p-6 text-center text-paper">
            <EyeOff className="h-6 w-6" aria-hidden="true" />
            <p className="max-w-xs text-sm">These photos may show injury or death.</p>
            <button
              onClick={() => setRevealed(true)}
              className="h-9 rounded border border-paper/60 px-4 text-sm font-semibold hover:bg-paper hover:text-ink"
            >
              Show photos
            </button>
          </div>
        )}
        {revealed && photos.length > 1 && (
          <>
            <button
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-paper/90 text-ink disabled:opacity-0"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => setIndex((i) => Math.min(photos.length - 1, i + 1))}
              disabled={index === photos.length - 1}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-paper/90 text-ink disabled:opacity-0"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <figcaption className="bg-ink px-3 py-1.5 text-xs text-paper/80 tabular">
          Photo {index + 1} of {photos.length}
        </figcaption>
      )}
    </figure>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 border-t border-line py-2.5 text-[15px] first:border-t-0">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}

function Confirmation({ c }: { c: Case }) {
  const { confirmCase, isConfirming, hasConfirmed } = useConfirmCase();
  const [count, setCount] = useState(c.confirmation_count || 0);
  const [verified, setVerified] = useState(!!c.community_verified);
  const [mine, setMine] = useState(false);

  useEffect(() => {
    setCount(c.confirmation_count || 0);
    setVerified(!!c.community_verified);
    setMine(hasConfirmed(c.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const done = verified || count >= CONFIRMATIONS_NEEDED;

  const handleConfirm = async () => {
    const result = await confirmCase(c.id);
    if (result?.success) {
      setCount(result.case.confirmation_count);
      setVerified(result.case.community_verified);
      setMine(true);
      toast.success('Your confirmation was recorded.');
    } else {
      toast.error("Your confirmation wasn't recorded. You may have already confirmed this case, or reached today's limit.");
    }
  };

  return (
    <section aria-labelledby="confirm-heading" className="rounded-md border border-line bg-paper p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id="confirm-heading" className="font-semibold">
          Community confirmation
        </h3>
        {!done && (
          <span className="text-sm tabular text-ink-muted">
            {count} of {CONFIRMATIONS_NEEDED}
          </span>
        )}
      </div>
      {!done && (
        <div className="mt-2 flex gap-1" aria-hidden="true">
          {Array.from({ length: CONFIRMATIONS_NEEDED }).map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < count ? 'bg-ink' : 'bg-line'}`} />
          ))}
        </div>
      )}
      <p className="mt-3 text-sm text-ink-muted">
        {done
          ? count >= CONFIRMATIONS_NEEDED
            ? `${count} people with knowledge of this incident have confirmed it.`
            : 'This case has been verified.'
          : 'If you witnessed this or know it happened, confirm it. A case is community-confirmed after two people do.'}
      </p>
      {!done && !mine && (
        <button
          onClick={handleConfirm}
          disabled={isConfirming}
          className="mt-3 h-10 rounded bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft disabled:opacity-60"
        >
          {isConfirming ? 'Confirming…' : 'I can confirm this happened'}
        </button>
      )}
      {mine && !done && <p className="mt-3 text-sm font-medium">You've confirmed this case.</p>}
    </section>
  );
}

/** Full body of a case: photos, narrative, facts, sources, confirmation. */
export function CaseBody({ c, onOwnPage = false }: { c: Case; onOwnPage?: boolean }) {
  const photos = (c.photos || []).filter(Boolean);
  const videos = (c.videoLinks || []).filter(Boolean);
  const sensitive = c.type === 'death' || c.type === 'assault';

  const facts: [string, React.ReactNode][] = [];
  if (c.policeStation) facts.push(['Police station', c.policeStation]);
  if (c.officersInvolved?.length)
    facts.push([
      c.officersInvolved.length === 1 ? 'Officer named' : 'Officers named',
      <ul key="o" className="space-y-0.5">
        {c.officersInvolved.map((o, i) => (
          <li key={i}>
            {o.name}
            {[o.rank, o.badge_number && `badge ${o.badge_number}`, o.station].filter(Boolean).length > 0 && (
              <span className="font-normal text-ink-muted">
                {' '}
                ({[o.rank, o.badge_number && `badge ${o.badge_number}`, o.station].filter(Boolean).join(', ')})
              </span>
            )}
          </li>
        ))}
      </ul>,
    ]);
  if (c.witnesses?.length) facts.push(['Witnesses', c.witnesses.join(', ')]);
  if (c.caseNumber) facts.push(['Case number', c.caseNumber]);
  if (c.legalStatus) facts.push(['Legal status', c.legalStatus]);
  if (typeof c.justiceServed === 'boolean')
    facts.push(['Accountability', c.justiceServed ? 'Someone has been held to account' : 'No one held to account, as far as we know']);
  if (c.medicalReport) facts.push(['Medical report', c.medicalReport]);
  if (c.compensation) facts.push(['Compensation', c.compensation]);

  const sourceIsUrl = c.source?.startsWith('http');

  return (
    <div className="space-y-8">
      <Photos photos={photos} sensitive={sensitive} />

      <section aria-labelledby="what-happened">
        <h3 id="what-happened" className="mb-2 text-sm font-semibold text-ink-muted">
          What happened
        </h3>
        {c.description ? (
          <div className="prose-testimony whitespace-pre-line text-ink">{c.description}</div>
        ) : (
          <p className="text-ink-muted">No description has been recorded for this case yet.</p>
        )}
      </section>

      {facts.length > 0 && (
        <section aria-labelledby="facts-heading">
          <h3 id="facts-heading" className="mb-1 text-sm font-semibold text-ink-muted">
            Details
          </h3>
          <dl>
            {facts.map(([label, value]) => (
              <Fact key={label} label={label}>
                {value}
              </Fact>
            ))}
          </dl>
        </section>
      )}

      {(videos.length > 0 || c.source || c.scraped_from_url) && (
        <section aria-labelledby="sources-heading">
          <h3 id="sources-heading" className="mb-2 text-sm font-semibold text-ink-muted">
            Sources and evidence
          </h3>
          <ul className="space-y-1.5 text-[15px]">
            {c.source && (
              <li>
                {sourceIsUrl ? (
                  <a href={c.source} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline underline-offset-4 hover:no-underline">
                    <span className="truncate">{hostOf(c.source)}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span>Source: {c.source.replace(/_/g, ' ')}</span>
                )}
              </li>
            )}
            {c.scraped_from_url && c.scraped_from_url !== c.source && (
              <li>
                <a href={c.scraped_from_url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline underline-offset-4 hover:no-underline">
                  <span className="truncate">Original report</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </li>
            )}
            {videos.map((v, i) => (
              <li key={v}>
                <a href={v} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline underline-offset-4 hover:no-underline">
                  <span className="truncate">Video {videos.length > 1 ? i + 1 : ''}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Confirmation c={c} />

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-muted">
        <span className="tabular">
          Case {c.id.slice(0, 8)}
          {c.created_at && ` · added ${formatCaseDate(c.created_at, 'short')}`}
        </span>
        {(
          <span className="flex items-center gap-4">
            <button
              onClick={() => {
                const url = `${window.location.origin}/case/${c.id}`;
                navigator.clipboard?.writeText(url).then(
                  () => toast.success('Link copied.'),
                  () => toast.error("The link couldn't be copied.")
                );
              }}
              className="inline-flex items-center gap-1 font-medium text-ink hover:underline"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Copy link
            </button>
            {!onOwnPage && (
              <Link to={`/case/${c.id}`} className="font-medium text-ink hover:underline">
                Open full page
              </Link>
            )}
          </span>
        )}
      </footer>
    </div>
  );
}
