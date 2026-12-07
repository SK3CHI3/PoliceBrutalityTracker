import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import DataSidebar, { EMPTY_FILTERS, countActiveFilters } from '@/components/DataSidebar';
import CaseModal from '@/components/CaseModal';
import SEOHead from '@/components/SEOHead';
import StructuredData from '@/components/StructuredData';
import { Case, FilterState } from '@/types';
import { useCases } from '@/hooks/useCases';
import { useVisitorTracking } from '@/hooks/useVisitorTracking';
import { matchesFilters } from '@/lib/caseFilters';

const MapView = lazy(() => import('@/components/MapView'));

const MapPage = () => {
  useVisitorTracking();

  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const { data: cases = [], isLoading, error, refetch } = useCases();

  const filteredCases = useMemo(() => cases.filter((c) => matchesFilters(c, filters)), [cases, filters]);

  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFiltersOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtersOpen]);

  const active = countActiveFilters(filters);

  const sidebar = (
    <DataSidebar
      filters={filters}
      onFiltersChange={setFilters}
      filteredCasesCount={filteredCases.length}
      totalCasesCount={cases.length}
      cases={cases}
    />
  );

  return (
    <>
      <SEOHead
        title="Map of police brutality cases in Kenya | PoliceBrutalityTracker"
        description="Every documented police brutality case in Kenya on one map. Filter by county, type of incident and date."
        keywords="police brutality map, Kenya incidents, interactive map, case tracking, county data"
        url="https://policebrutalitytracker.co.ke/map"
      />
      <StructuredData cases={filteredCases} pageType="map" />

      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-paper">
        <SiteHeader
          variant="app"
          extra={
            <button
              onClick={() => setFiltersOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded border border-line bg-card px-3 text-sm font-medium text-ink md:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters{active > 0 ? ` (${active})` : ''}
            </button>
          }
        />

        <div className="flex min-h-0 flex-1">
          <aside aria-label="Filters" className="hidden w-80 shrink-0 border-r border-line md:block">
            {sidebar}
          </aside>

          <main className="relative min-h-0 flex-1">
            {error ? (
              <div className="flex h-full items-center justify-center p-6">
                <div className="max-w-sm text-center">
                  <p className="font-semibold text-ink">The cases couldn't be loaded.</p>
                  <p className="mt-1 text-sm text-ink-muted">Check your connection, then try again.</p>
                  <button
                    onClick={() => refetch()}
                    className="mt-4 h-9 rounded bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft"
                  >
                    Try again
                  </button>
                </div>
              </div>
            ) : (
              <Suspense fallback={<div className="absolute inset-0 bg-paper" />}>
                <MapView
                  cases={filteredCases}
                  filterKey={active > 0 ? JSON.stringify(filters) : ''}
                  onViewDetails={setSelectedCase}
                />
              </Suspense>
            )}
            {isLoading && (
              <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-line bg-card px-4 py-1.5 text-sm text-ink-muted shadow">
                Loading cases…
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile filter sheet */}
      {filtersOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex h-[85dvh] flex-col overflow-hidden rounded-t-lg bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h2 className="font-semibold">Filters</h2>
              <button
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-9 items-center gap-1 rounded px-2 text-sm font-semibold text-ink hover:bg-secondary"
              >
                Show {filteredCases.length.toLocaleString()} cases
                <X className="ml-1 h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{sidebar}</div>
          </div>
        </div>
      )}

      {selectedCase && <CaseModal case={selectedCase} onClose={() => setSelectedCase(null)} />}
    </>
  );
};

export default MapPage;
