import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, MapPin, Plus, Trash2, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { SubmitCaseData } from '@/types';
import { useSubmitCase } from '@/hooks/useCases';
import LocationPickerModal from '@/components/LocationPickerModal';
import { CASE_GROUPS, CASE_TYPES, CASE_TYPE_ORDER } from '@/lib/caseTypes';

interface LocationData {
  latitude: number;
  longitude: number;
  location: string;
  county: string;
}

interface SubmitCaseModalProps {
  onClose: () => void;
}

type FieldErrors = Partial<Record<'victimName' | 'date' | 'type' | 'location' | 'description' | 'reporterContact', string>>;

const field =
  'w-full rounded border border-input bg-card px-3 text-[15px] text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none aria-[invalid=true]:border-death';
const label = 'mb-1.5 block text-sm font-semibold text-ink';
const hint = 'mt-1 text-sm text-ink-muted';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm font-medium text-death">
      {message}
    </p>
  );
}

function ListInput({
  id,
  items,
  onChange,
  placeholder,
  addLabel,
}: {
  id: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  addLabel: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...items, v]);
    setDraft('');
  };
  return (
    <div>
      {items.length > 0 && (
        <ul className="mb-2 divide-y divide-line rounded border border-line bg-card">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2 text-[15px]">
              <span className="min-w-0 truncate">{item}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                aria-label={`Remove ${item}`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-secondary hover:text-ink"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className={`${field} h-10`}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded border border-ink/25 bg-card px-3 text-sm font-semibold hover:border-ink disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-6">
      <legend className="sr-only">{title}</legend>
      <h3 className="text-lg font-bold font-narrow" aria-hidden="true">
        {title}
      </h3>
      {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      <div className="mt-4 space-y-5">{children}</div>
    </fieldset>
  );
}

const SubmitCaseModal = ({ onClose }: SubmitCaseModalProps) => {
  const [form, setForm] = useState<Partial<SubmitCaseData>>({ videoLinks: [], officerNames: [], witnesses: [] });
  const [location, setLocation] = useState<LocationData | null>(null);
  const [pickingLocation, setPickingLocation] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const submit = useSubmitCase();

  const set = <K extends keyof SubmitCaseData>(key: K, value: SubmitCaseData[K] | undefined) =>
    setForm((f) => ({ ...f, [key]: value }));

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    if (!form.victimName?.trim()) e.victimName = "Enter the person's name, or write “Unknown”.";
    if (!form.date) e.date = 'Enter the date it happened. An approximate date is fine.';
    if (!form.type) e.type = 'Choose what happened.';
    if (!location) e.location = 'Choose where it happened.';
    if (!form.description?.trim()) e.description = 'Describe what happened.';
    if (form.wantsUpdates && !form.reporterContact?.trim()) e.reporterContact = 'Add a phone number or email, or untick updates.';
    return e;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    const firstError = Object.keys(e)[0];
    if (firstError) {
      document.getElementById(firstError === 'location' ? 'location-button' : firstError)?.focus();
      return;
    }
    try {
      await submit.mutateAsync({
        ...(form as SubmitCaseData),
        location: location!.location,
        county: location!.county,
        latitude: location!.latitude,
        longitude: location!.longitude,
        isAnonymous: true,
      });
      onClose();
    } catch {
      // The mutation hook shows the error toast
    }
  };

  const err = (k: keyof FieldErrors) =>
    errors[k] ? { 'aria-invalid': true as const, 'aria-describedby': `${k}-error` } : {};

  if (pickingLocation) {
    return (
      <LocationPickerModal
        onClose={() => setPickingLocation(false)}
        initialLocation={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setErrors((e) => ({ ...e, location: undefined }));
          setPickingLocation(false);
        }}
      />
    );
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !submit.isPending && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-lg bg-paper text-ink shadow-2xl focus:outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[92vh] sm:w-[min(42rem,calc(100vw-3rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg">
          <div className="flex items-start justify-between gap-4 border-b border-line bg-card px-5 py-4 sm:px-7">
            <div>
              <Dialog.Title className="text-2xl font-bold font-narrow">Report a case</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-ink-muted">
                Reports are anonymous. We review each one before it's published.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-secondary hover:text-ink"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="modal-scroll custom-scrollbar flex-1 space-y-8 overflow-y-auto px-5 pb-8 pt-6 sm:px-7">
              <Section title="The person affected">
                <div className="grid gap-5 sm:grid-cols-[1fr_7rem]">
                  <div>
                    <label htmlFor="victimName" className={label}>
                      Name
                    </label>
                    <input
                      id="victimName"
                      value={form.victimName || ''}
                      onChange={(e) => set('victimName', e.target.value)}
                      className={`${field} h-10`}
                      autoComplete="off"
                      {...err('victimName')}
                    />
                    <FieldError id="victimName-error" message={errors.victimName} />
                  </div>
                  <div>
                    <label htmlFor="age" className={label}>
                      Age <span className="font-normal text-ink-muted">(optional)</span>
                    </label>
                    <input
                      id="age"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={120}
                      value={form.age ?? ''}
                      onChange={(e) => set('age', parseInt(e.target.value) || undefined)}
                      className={`${field} h-10`}
                    />
                  </div>
                </div>
              </Section>

              <Section title="What happened">
                <div>
                  <span id="type-label" className={label}>
                    Type of incident
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="type-label"
                    aria-describedby={errors.type ? 'type-error' : undefined}
                    className="grid gap-2 sm:grid-cols-2"
                  >
                    {CASE_TYPE_ORDER.map((t, i) => {
                      const checked = form.type === t;
                      return (
                        <label
                          key={t}
                          className={`flex cursor-pointer items-center gap-2.5 rounded border px-3 py-2.5 text-[15px] ${
                            checked ? 'border-ink bg-card ring-1 ring-ink' : 'border-input bg-card hover:border-ink/50'
                          }`}
                        >
                          <input
                            id={i === 0 ? 'type' : undefined}
                            type="radio"
                            name="type"
                            value={t}
                            checked={checked}
                            onChange={() => set('type', t)}
                            className="h-4 w-4 accent-[#18223A]"
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: CASE_GROUPS[CASE_TYPES[t].group].color }}
                            aria-hidden="true"
                          />
                          {CASE_TYPES[t].label}
                        </label>
                      );
                    })}
                  </div>
                  <FieldError id="type-error" message={errors.type} />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="date" className={label}>
                      Date
                    </label>
                    <input
                      id="date"
                      type="date"
                      max={today}
                      value={form.date || ''}
                      onChange={(e) => set('date', e.target.value)}
                      className={`${field} h-10`}
                      {...err('date')}
                    />
                    <FieldError id="date-error" message={errors.date} />
                  </div>
                  <div>
                    <label htmlFor="time" className={label}>
                      Time <span className="font-normal text-ink-muted">(optional)</span>
                    </label>
                    <input
                      id="time"
                      type="time"
                      value={form.time || ''}
                      onChange={(e) => set('time', e.target.value)}
                      className={`${field} h-10`}
                    />
                  </div>
                </div>

                <div>
                  <span className={label}>Place</span>
                  {location ? (
                    <div className="flex items-center justify-between gap-3 rounded border border-line bg-card px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{location.location}</p>
                        <p className="text-sm text-ink-muted">{location.county} County</p>
                      </div>
                      <button
                        id="location-button"
                        type="button"
                        onClick={() => setPickingLocation(true)}
                        className="shrink-0 text-sm font-semibold underline underline-offset-4 hover:no-underline"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      id="location-button"
                      type="button"
                      onClick={() => setPickingLocation(true)}
                      aria-describedby={errors.location ? 'location-error' : undefined}
                      className={`flex h-12 w-full items-center justify-center gap-2 rounded border border-dashed bg-card text-[15px] font-semibold hover:border-ink ${
                        errors.location ? 'border-death' : 'border-ink/40'
                      }`}
                    >
                      <MapPin className="h-4 w-4" />
                      Choose on a map
                    </button>
                  )}
                  <FieldError id="location-error" message={errors.location} />
                </div>

                <div>
                  <label htmlFor="description" className={label}>
                    Description
                  </label>
                  <textarea
                    id="description"
                    rows={5}
                    value={form.description || ''}
                    onChange={(e) => set('description', e.target.value)}
                    className={`${field} py-2 font-serif text-base leading-relaxed`}
                    {...err('description')}
                  />
                  <p className={hint}>What happened, who was involved, and what happened afterwards, as far as you know.</p>
                  <FieldError id="description-error" message={errors.description} />
                </div>

                <div>
                  <label htmlFor="justice" className={label}>
                    Has anyone been held to account? <span className="font-normal text-ink-muted">(optional)</span>
                  </label>
                  <select
                    id="justice"
                    value={form.justiceServed === undefined ? '' : String(form.justiceServed)}
                    onChange={(e) => set('justiceServed', e.target.value === '' ? undefined : e.target.value === 'true')}
                    className={`${field} h-10`}
                  >
                    <option value="">I don't know</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </div>
              </Section>

              <Section title="People and evidence" description="All optional. Add what you know.">
                <div>
                  <label htmlFor="officer-input" className={label}>
                    Officers involved
                  </label>
                  <ListInput
                    id="officer-input"
                    items={form.officerNames || []}
                    onChange={(v) => set('officerNames', v)}
                    placeholder="Name, rank or badge number"
                    addLabel="Add"
                  />
                </div>
                <div>
                  <label htmlFor="witness-input" className={label}>
                    Witnesses
                  </label>
                  <ListInput
                    id="witness-input"
                    items={form.witnesses || []}
                    onChange={(v) => set('witnesses', v)}
                    placeholder="Name of a witness"
                    addLabel="Add"
                  />
                </div>
                <div>
                  <label htmlFor="video-input" className={label}>
                    Links to videos or reports
                  </label>
                  <ListInput
                    id="video-input"
                    items={form.videoLinks || []}
                    onChange={(v) => set('videoLinks', v)}
                    placeholder="https://"
                    addLabel="Add"
                  />
                </div>
                <div>
                  <label htmlFor="photos" className={label}>
                    Photos
                  </label>
                  <input
                    id="photos"
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => set('photos', e.target.files ? Array.from(e.target.files) : [])}
                    className="block w-full text-sm text-ink-muted file:mr-3 file:h-10 file:rounded file:border file:border-ink/25 file:bg-card file:px-3 file:text-sm file:font-semibold file:text-ink hover:file:border-ink"
                  />
                  {form.photos && form.photos.length > 0 && (
                    <p className={hint}>
                      {form.photos.length} {form.photos.length === 1 ? 'photo' : 'photos'} selected
                    </p>
                  )}
                  <p className={hint}>Photos can carry location data. Take a screenshot of a photo first if that worries you.</p>
                </div>
              </Section>

              <Section title="Hearing back from us">
                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    checked={!!form.wantsUpdates}
                    onCheckedChange={(c) => set('wantsUpdates', !!c)}
                    className="mt-0.5"
                  />
                  <span className="text-[15px]">Tell me when this case is reviewed</span>
                </label>
                {form.wantsUpdates && (
                  <div>
                    <label htmlFor="reporterContact" className={label}>
                      Phone or email
                    </label>
                    <input
                      id="reporterContact"
                      value={form.reporterContact || ''}
                      onChange={(e) => set('reporterContact', e.target.value)}
                      className={`${field} h-10`}
                      autoComplete="off"
                      {...err('reporterContact')}
                    />
                    <p className={hint}>
                      It's never shown on the site. Leave this out if being contacted could put you at risk.
                    </p>
                    <FieldError id="reporterContact-error" message={errors.reporterContact} />
                  </div>
                )}
              </Section>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-line bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-7">
              <button
                type="button"
                onClick={onClose}
                disabled={submit.isPending}
                className="h-11 rounded px-4 text-sm font-semibold text-ink hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submit.isPending}
                className="inline-flex h-11 items-center justify-center gap-2 rounded bg-ink px-5 text-sm font-semibold text-paper hover:bg-ink-soft disabled:opacity-70"
              >
                {submit.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {submit.isPending ? 'Sending…' : 'Send for review'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default SubmitCaseModal;
