import { Case } from '@/types';
import { CASE_TYPES, CASE_GROUPS, caseTypeLabel } from '@/lib/caseTypes';

export const CASE_TYPE_META: Record<Case['type'], { label: string; color: string; badgeClass: string }> =
  Object.fromEntries(
    (Object.keys(CASE_TYPES) as Case['type'][]).map((t) => {
      const group = CASE_TYPES[t].group;
      const badgeClass =
        group === 'death'
          ? 'bg-death-soft text-death border-death/30'
          : group === 'disappeared'
          ? 'bg-disappeared-soft text-disappeared border-disappeared/30'
          : 'bg-violence-soft text-violence border-violence/30';
      return [t, { label: CASE_TYPES[t].label, color: CASE_GROUPS[group].color, badgeClass }];
    })
  ) as Record<Case['type'], { label: string; color: string; badgeClass: string }>;

export const formatCaseType = (type: string | null | undefined): string => caseTypeLabel(type);

export const formatRelativeDate = (dateString: string | null | undefined): string => {
  if (!dateString) return 'Unknown date';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Invalid date';

  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays <= 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 14) return '1 week ago';
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return `${Math.floor(diffDays / 30)} months ago`;
};

export const formatFullDate = (dateString: string | null | undefined): string => {
  if (!dateString) return 'Date unknown';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Date unknown';
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
};

export interface HomeStats {
  totalCases: number;
  deathsCount: number;
  enforcedDisappearancesCount: number;
  earliestYear: number | null;
  latestUpdate: Date | null;
}

export const computeHomeStats = (cases: Case[] | undefined): HomeStats => {
  if (!cases || cases.length === 0) {
    return { totalCases: 0, deathsCount: 0, enforcedDisappearancesCount: 0, earliestYear: null, latestUpdate: null };
  }

  let earliestYear: number | null = null;
  let latestUpdate: Date | null = null;

  for (const c of cases) {
    if (c.date) {
      const d = new Date(c.date);
      if (!isNaN(d.getTime())) {
        const year = d.getFullYear();
        if (earliestYear === null || year < earliestYear) earliestYear = year;
      }
    }
    const updatedStr = c.updated_at || c.created_at || c.date;
    if (updatedStr) {
      const updated = new Date(updatedStr);
      if (!isNaN(updated.getTime()) && (!latestUpdate || updated > latestUpdate)) {
        latestUpdate = updated;
      }
    }
  }

  return {
    totalCases: cases.length,
    deathsCount: cases.filter((c) => c.type === 'death').length,
    enforcedDisappearancesCount: cases.filter((c) => c.type === 'enforced_disappearance').length,
    earliestYear,
    latestUpdate,
  };
};
