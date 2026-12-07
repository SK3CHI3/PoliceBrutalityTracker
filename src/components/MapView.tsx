import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Map, {
  AttributionControl,
  Layer,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import type { GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Case } from '@/types';
import { useIsMobile } from '@/hooks/use-mobile';
import { getCountyCentroid } from '@/lib/countyCentroids';
import { normalizeCountyName } from '@/utils/countyNormalization';
import {
  CASE_GROUPS,
  CASE_GROUP_ORDER,
  caseGroup,
  caseTypeLabel,
  displayName,
  formatCaseDate,
  formatPlace,
  hasMappableLocation,
  hasRealName,
  isApproximateLocation,
} from '@/lib/caseTypes';

interface MapViewProps {
  cases: Case[];
  /** Changes whenever the filters change; the map then zooms to the cases that are left */
  filterKey?: string;
  onViewDetails?: (caseItem: Case) => void;
  /** @deprecated kept for callers that still pass it */
  onCaseSelect?: (caseItem: Case) => void;
}

const BASEMAP = 'https://tiles.openfreemap.org/styles/positron';
const KENYA_BOUNDS: [[number, number], [number, number]] = [
  [33.9, -4.75],
  [41.95, 5.45],
];
// Keep panning close to Kenya — the rest of the world is masked out anyway
const MAX_BOUNDS: [[number, number], [number, number]] = [
  // Generous on purpose: a tall phone screen needs ~17° of latitude to show
  // all of Kenya, and maxBounds would otherwise force a crop. The mask hides
  // everything outside the border anyway.
  [28, -13],
  [48, 13],
];
// World polygon with Kenya cut out (geoBoundaries ADM0, public domain), plus
// Kenya's outline. Generated once into /public so it isn't in the JS bundle.
const KENYA_MASK_URL = '/geo/kenya-mask.geojson';
// Past this zoom, points that still share a spot are cases placed on the same
// county centroid — we show them as a list instead of zooming further.
const CLUSTER_MAX_ZOOM = 13;
// Never zoom past this for a case whose location is only known to county level.
const APPROX_MAX_ZOOM = 8;
// How close to go for a case with an exact place
const EXACT_ZOOM = 15;

/**
 * Bounds of where most of the points are. With ten or more points the
 * outermost tenth on each side is left out, so a couple of far-off cases
 * don't stop the map from zooming in on where the rest happened.
 */
function medianPoint(pts: number[][]): [number, number] {
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  return [mid(pts.map((p) => p[0])), mid(pts.map((p) => p[1]))];
}

// Keep fitted content clear of the Key in the bottom-left corner
function fitPadding(isMobile: boolean) {
  return isMobile ? 48 : { top: 70, right: 80, bottom: 110, left: 200 };
}

function coreBounds(pts: number[][]): [number, number, number, number] {
  const lngs = pts.map((p) => p[0]).sort((a, b) => a - b);
  const lats = pts.map((p) => p[1]).sort((a, b) => a - b);
  const cut = pts.length >= 10 ? Math.floor(pts.length * 0.1) : 0;
  const last = pts.length - 1 - cut;
  return [lngs[cut], lats[cut], lngs[last], lats[last]];
}

type Hover =
  | { kind: 'case'; key: string; caseId: string; lng: number; lat: number }
  | { kind: 'cluster'; key: string; clusterId: number; count: number; deaths: number; lng: number; lat: number };

type Selection =
  | { kind: 'case'; caseId: string; lng: number; lat: number }
  | { kind: 'stack'; caseIds: string[]; lng: number; lat: number };

const MapView = ({ cases, filterKey, onViewDetails, onCaseSelect }: MapViewProps) => {
  const isMobile = useIsMobile();
  const mapRef = useRef<MapRef>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [hoverNames, setHoverNames] = useState<{ key: string; names: string[]; counties: string[] } | null>(null);
  const hoverId = hover?.kind === 'case' ? hover.caseId : null;
  // Once someone pans or zooms, stop re-fitting the map on resize
  const userMoved = useRef(false);
  const [cursor, setCursor] = useState<string>('');

  const caseById = useMemo(() => {
    const m = new globalThis.Map<string, Case>();
    cases.forEach((c) => m.set(c.id, c));
    return m;
  }, [cases]);

  const mappable = useMemo(() => cases.filter(hasMappableLocation), [cases]);
  const unmappedCount = cases.length - mappable.length;

  const geojson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: 'FeatureCollection',
      features: mappable.map((c) => {
        const group = caseGroup(c.type);
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [c.coordinates[1], c.coordinates[0]] },
          properties: {
            id: c.id,
            group,
            color: CASE_GROUPS[group].color,
            approx: isApproximateLocation(c) ? 1 : 0,
          },
        };
      }),
    }),
    [mappable]
  );

  const groupCounts = useMemo(() => {
    const counts = { death: 0, disappeared: 0, violence: 0 };
    cases.forEach((c) => counts[caseGroup(c.type)]++);
    return counts;
  }, [cases]);

  // Close the popup if the selected case is filtered away
  useEffect(() => {
    if (!selection) return;
    const ids = selection.kind === 'case' ? [selection.caseId] : selection.caseIds;
    if (!ids.some((id) => caseById.has(id))) setSelection(null);
  }, [caseById, selection]);

  const openDetails = useCallback(
    (c: Case) => {
      if (onViewDetails) onViewDetails(c);
      else onCaseSelect?.(c);
    },
    [onViewDetails, onCaseSelect]
  );

  const fitKenya = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    map.resize();
    map.fitBounds(KENYA_BOUNDS, { padding: isMobile ? 16 : 40, duration: 0 });
  }, [isMobile]);

  const handleLoad = () => {
    fitKenya();
    // The container can still be settling (lazy load, sidebar layout) on first load
    requestAnimationFrame(fitKenya);
  };

  // When the filters change, zoom to what's left (or back to all of Kenya)
  const lastFilterKey = useRef(filterKey);
  useEffect(() => {
    if (filterKey === lastFilterKey.current) return;
    lastFilterKey.current = filterKey;
    const t = setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      setSelection(null);
      const pts = geojson.features.map((f) => f.geometry.coordinates);
      if (!filterKey || pts.length === 0) {
        userMoved.current = false;
        map.fitBounds(KENYA_BOUNDS, { padding: isMobile ? 16 : 40, duration: 700 });
        return;
      }
      const [w, s, e, n] = coreBounds(pts);
      userMoved.current = true;
      // Stop around county level: a filter result is an overview, not a street view
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: fitPadding(isMobile), maxZoom: 9.5, duration: 700 }
      );
    }, 350); // let typing in the search box settle first
    return () => clearTimeout(t);
  }, [filterKey, geojson, isMobile]);

  const handleResize = () => {
    if (!userMoved.current) fitKenya();
  };

  const handleClick = async (e: MapLayerMouseEvent) => {
    const map = mapRef.current;
    const feature = e.features?.[0];
    if (!map || !feature) {
      setSelection(null);
      return;
    }
    const [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates;
    const props = feature.properties || {};

    setHover(null);

    if (props.cluster) {
      const source = map.getSource('cases') as GeoJSONSource | undefined;
      if (!source) return;
      const clusterId = props.cluster_id as number;
      const leaves = await source.getClusterLeaves(clusterId, Infinity, 0);
      const leafPts = leaves.map((l) => (l.geometry as GeoJSON.Point).coordinates);
      const [w, s, e2, n] = coreBounds(leafPts);
      const allApprox = leaves.every((l) => l.properties?.approx === 1);

      if (e2 - w < 0.002 && n - s < 0.002) {
        // Everything in this group sits on one spot (usually a county centre) — list them.
        setSelection({ kind: 'stack', caseIds: leaves.map((l) => l.properties?.id as string), lng, lat });
        const zoom = allApprox ? APPROX_MAX_ZOOM : Math.max(map.getZoom(), EXACT_ZOOM);
        // Bring the point into the lower half so the list has room above it
        map.flyTo({ center: [lng, lat], zoom, duration: 700, offset: [0, isMobile ? 140 : 120] });
        return;
      }

      // Go straight to where these cases are, in one move: zoom to fit the
      // main group, centred on its middle case so the densest spot is in view
      setSelection(null);
      const cam = map.cameraForBounds(
        [
          [w, s],
          [e2, n],
        ],
        { padding: fitPadding(isMobile) }
      );
      const maxZoom = allApprox ? APPROX_MAX_ZOOM + 1 : EXACT_ZOOM;
      const zoom = Math.min(Math.max(cam?.zoom ?? map.getZoom() + 2, map.getZoom() + 1), maxZoom);
      map.flyTo({ center: medianPoint(leafPts), zoom, duration: 900, offset: isMobile ? [0, 0] : [60, -40] });
      return;
    }

    const id = props.id as string;
    const approx = props.approx === 1;
    setSelection({ kind: 'case', caseId: id, lng, lat });
    // Exact places get a street-level view; county-only places stop at county level
    const targetZoom = approx ? APPROX_MAX_ZOOM : Math.max(map.getZoom(), EXACT_ZOOM);
    map.flyTo({ center: [lng, lat], zoom: targetZoom, duration: 800, offset: [0, isMobile ? 120 : 80] });
  };

  const handleMouseMove = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0];
    setCursor(f ? 'pointer' : '');
    if (!f) {
      if (hover) setHover(null);
      return;
    }
    const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates;
    const p = f.properties || {};
    if (p.cluster) {
      const key = `cluster-${p.cluster_id}`;
      if (hover?.key === key) return;
      setHover({ kind: 'cluster', key, clusterId: p.cluster_id, count: p.point_count, deaths: p.deaths ?? 0, lng, lat });
      // Fetch a few of the names in the cluster for the preview
      const source = mapRef.current?.getSource('cases') as GeoJSONSource | undefined;
      source
        ?.getClusterLeaves(p.cluster_id, 300, 0)
        .then((leaves) => {
          const leafCases = leaves
            .map((l) => caseById.get(l.properties?.id as string))
            .filter((c): c is Case => !!c);
          // Counties in this group, most cases first
          const tally = new globalThis.Map<string, number>();
          for (const c of leafCases) {
            const name = normalizeCountyName(c.county);
            if (name !== 'Unknown County') tally.set(name, (tally.get(name) || 0) + 1);
          }
          const counties = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
          const names = leafCases
            .filter((c) => hasRealName(c.victimName))
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            .slice(0, 3)
            .map((c) => (c.victimName as string).trim());
          setHoverNames({ key, names, counties });
        })
        .catch(() => {});
      return;
    }
    const key = `case-${p.id}`;
    if (hover?.key === key) return;
    setHover({ kind: 'case', key, caseId: p.id as string, lng, lat });
  };

  const hoverCase = hover?.kind === 'case' ? caseById.get(hover.caseId) : undefined;
  // Don't preview what is already open
  const showHover =
    !isMobile &&
    hover &&
    !(selection?.kind === 'case' && hover.kind === 'case' && selection.caseId === hover.caseId) &&
    (hover.kind === 'cluster' || hoverCase);

  const selectedCase = selection?.kind === 'case' ? caseById.get(selection.caseId) : undefined;
  const stackCases =
    selection?.kind === 'stack'
      ? selection.caseIds.map((id) => caseById.get(id)).filter((c): c is Case => !!c)
      : [];

  return (
    <div className="absolute inset-0 bg-paper">
      <Map
        ref={mapRef}
        initialViewState={{ bounds: KENYA_BOUNDS, fitBoundsOptions: { padding: 32 } }}
        style={{ width: '100%', height: '100%' }}
        mapStyle={BASEMAP}
        minZoom={4.5}
        maxZoom={17}
        maxBounds={MAX_BOUNDS}
        attributionControl={false}
        interactiveLayerIds={['clusters', 'case-points']}
        cursor={cursor}
        onLoad={handleLoad}
        onClick={handleClick}
        onResize={handleResize}
        onMoveStart={(e) => {
          // Only count moves the person made, not our own fitBounds/easeTo
          if ((e as { originalEvent?: unknown }).originalEvent) userMoved.current = true;
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          setCursor('');
          setHover(null);
        }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        <AttributionControl position="bottom-right" compact />

        {/* Show only Kenya: cover neighbouring countries and their labels */}
        <Source id="kenya-mask" type="geojson" data={KENYA_MASK_URL}>
          <Layer
            id="outside-kenya"
            type="fill"
            filter={['==', ['get', 'kind'], 'mask']}
            paint={{ 'fill-color': '#EEF0EF', 'fill-opacity': 1 }}
          />
          <Layer
            id="kenya-border"
            type="line"
            filter={['==', ['get', 'kind'], 'outline']}
            paint={{ 'line-color': '#18223A', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 10, 2], 'line-opacity': 0.55 }}
          />
        </Source>

        <Source
          id="cases"
          type="geojson"
          data={geojson}
          cluster
          clusterRadius={36}
          clusterMaxZoom={CLUSTER_MAX_ZOOM}
          clusterProperties={{
            deaths: ['+', ['case', ['==', ['get', 'group'], 'death'], 1, 0]],
          }}
        >
          {/* Clusters are ink, never red: a cluster's colour must not imply all of it is deaths */}
          <Layer
            id="clusters"
            type="circle"
            filter={['has', 'point_count']}
            paint={{
              'circle-color': '#18223A',
              'circle-opacity': 0.9,
              'circle-radius': ['step', ['get', 'point_count'], 13, 10, 17, 50, 22, 200, 28],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#EEF0EF',
            }}
          />
          {/* A red arc-like ring shows that a cluster contains deaths */}
          <Layer
            id="cluster-deaths-ring"
            type="circle"
            filter={['all', ['has', 'point_count'], ['>', ['get', 'deaths'], 0]]}
            paint={{
              'circle-color': 'rgba(0,0,0,0)',
              'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 25, 200, 31],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#C0262D',
            }}
          />
          <Layer
            id="cluster-count"
            type="symbol"
            filter={['has', 'point_count']}
            layout={{
              'text-field': ['get', 'point_count_abbreviated'],
              'text-font': ['Noto Sans Bold'],
              'text-size': 12,
              'text-allow-overlap': true,
            }}
            paint={{ 'text-color': '#F8F9F8' }}
          />
          {/* Exact locations are filled dots; county-level locations are rings */}
          <Layer
            id="case-points"
            type="circle"
            filter={['!', ['has', 'point_count']]}
            paint={{
              'circle-color': ['case', ['==', ['get', 'approx'], 1], '#F8F9F8', ['get', 'color']],
              'circle-radius': [
                'case',
                ['==', ['get', 'id'], hoverId ?? ''],
                9,
                ['==', ['get', 'id'], selection?.kind === 'case' ? selection.caseId : ''],
                9,
                6.5,
              ],
              'circle-stroke-width': ['case', ['==', ['get', 'approx'], 1], 3, 2],
              'circle-stroke-color': ['case', ['==', ['get', 'approx'], 1], ['get', 'color'], '#F8F9F8'],
            }}
          />
        </Source>

        {showHover && (
          <Popup
            longitude={hover.lng}
            latitude={hover.lat}
            offset={hover.kind === 'cluster' ? 26 : 12}
            closeButton={false}
            closeOnClick={false}
            maxWidth="260px"
            className="case-popup case-hover"
          >
            {hover.kind === 'case' && hoverCase ? (
              <HoverCase c={hoverCase} />
            ) : hover.kind === 'cluster' ? (
              <HoverCluster
                count={hover.count}
                deaths={hover.deaths}
                names={hoverNames?.key === hover.key ? hoverNames.names : null}
                counties={hoverNames?.key === hover.key ? hoverNames.counties : null}
              />
            ) : null}
          </Popup>
        )}

        {selection && selectedCase && (
          <Popup
            longitude={selection.lng}
            latitude={selection.lat}
            offset={14}
            closeButton={false}
            closeOnClick={false}
            maxWidth="300px"
            className="case-popup"
            onClose={() => setSelection(null)}
          >
            <CasePopupCard
              c={selectedCase}
              onClose={() => setSelection(null)}
              onOpen={() => openDetails(selectedCase)}
            />
          </Popup>
        )}

        {selection?.kind === 'stack' && stackCases.length > 0 && (
          <Popup
            longitude={selection.lng}
            latitude={selection.lat}
            offset={20}
            closeButton={false}
            closeOnClick={false}
            maxWidth="320px"
            className="case-popup"
            onClose={() => setSelection(null)}
          >
            <StackList cases={stackCases} onClose={() => setSelection(null)} onOpen={openDetails} />
          </Popup>
        )}
      </Map>

      <MapLegend counts={groupCounts} unmappedCount={unmappedCount} compact={isMobile} />

      {cases.length === 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none p-4">
          <div className="max-w-xs rounded-md border border-line bg-card px-5 py-4 text-center shadow-lg">
            <p className="font-semibold text-ink">No cases match these filters</p>
            <p className="mt-1 text-sm text-ink-muted">Remove a filter or widen the date range to see more.</p>
          </div>
        </div>
      )}
    </div>
  );
};

function GroupDot({ type, approx }: { type: string; approx?: boolean }) {
  const color = CASE_GROUPS[caseGroup(type)].color;
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={approx ? { boxShadow: `inset 0 0 0 2px ${color}` } : { background: color }}
    />
  );
}

function HoverCase({ c }: { c: Case }) {
  return (
    <div className="max-w-[240px] px-3 py-2.5 font-sans text-ink">
      <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <GroupDot type={c.type} approx={isApproximateLocation(c)} />
        {caseTypeLabel(c.type)}, {formatCaseDate(c.date, 'short')}
      </div>
      <p className="mt-0.5 font-bold leading-tight">{displayName(c.victimName)}</p>
      <p className="text-xs text-ink-muted">{formatPlace(c.location, c.county)}</p>
      <p className="mt-1.5 text-[11px] text-ink-faint">Click to see more</p>
    </div>
  );
}

function clusterPlace(counties: string[] | null): string {
  if (!counties || counties.length === 0) return '';
  if (counties.length === 1) return ` in ${counties[0]}`;
  if (counties.length === 2) return ` in ${counties[0]} and ${counties[1]}`;
  return ` across ${counties.length} counties`;
}

function HoverCluster({
  count,
  deaths,
  names,
  counties,
}: {
  count: number;
  deaths: number;
  names: string[] | null;
  counties: string[] | null;
}) {
  return (
    <div className="max-w-[240px] px-3 py-2.5 font-sans text-ink">
      <p className="font-bold leading-tight">
        {count.toLocaleString()} {count === 1 ? 'case' : 'cases'}
        {clusterPlace(counties)}
      </p>
      {counties && counties.length > 2 && (
        <p className="text-xs text-ink-muted">Mostly {counties[0]}</p>
      )}
      {deaths > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-ink-muted">
          <span className="h-2 w-2 rounded-full bg-death" aria-hidden="true" />
          {deaths === count ? 'All killed' : `${deaths.toLocaleString()} killed`}
        </p>
      )}
      {names && names.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-xs text-ink">
          {names.map((n) => (
            <li key={n} className="truncate">{n}</li>
          ))}
          {count > names.length && <li className="text-ink-faint">and {(count - names.length).toLocaleString()} more</li>}
        </ul>
      )}
      <p className="mt-1.5 text-[11px] text-ink-faint">Click to zoom in</p>
    </div>
  );
}

function CasePopupCard({ c, onClose, onOpen }: { c: Case; onClose: () => void; onOpen: () => void }) {
  const approx = isApproximateLocation(c);
  return (
    <div className="relative w-[280px] p-4 font-sans text-ink">
      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-secondary hover:text-ink"
      >
        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      <div className="flex items-center gap-2 pr-8 text-[13px] font-medium text-ink-muted">
        <GroupDot type={c.type} />
        {caseTypeLabel(c.type)}
        {c.status === 'confirmed' ? <span className="text-ink">· Confirmed</span> : <span>· Unconfirmed</span>}
      </div>
      <h3 className="mt-1.5 text-lg font-bold leading-tight font-narrow">{displayName(c.victimName)}</h3>
      <dl className="mt-2 space-y-0.5 text-sm text-ink-muted">
        <div>
          <dt className="sr-only">Date</dt>
          <dd>{formatCaseDate(c.date)}</dd>
        </div>
        <div>
          <dt className="sr-only">Place</dt>
          <dd>
            {formatPlace(c.location, c.county)}
            {approx && <span className="block text-xs text-ink-faint">Shown at county centre — exact place not recorded</span>}
          </dd>
        </div>
      </dl>
      <button
        onClick={onOpen}
        className="mt-3 w-full rounded bg-ink py-2 text-sm font-semibold text-paper hover:bg-ink-soft"
      >
        Read the case
      </button>
    </div>
  );
}

function StackList({ cases, onClose, onOpen }: { cases: Case[]; onClose: () => void; onOpen: (c: Case) => void }) {
  const raw = cases[0]?.county;
  const county = getCountyCentroid(raw)?.name || (raw ? raw.replace(/(^|\s)\S/g, (ch) => ch.toUpperCase()) : 'this area');
  const sorted = [...cases].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return (
    <div className="w-[300px] font-sans text-ink">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 pb-2.5 pt-3.5">
        <div>
          <p className="font-bold leading-tight">
            {cases.length} cases in {county}
          </p>
          <p className="text-xs text-ink-muted">These share one point on the map. Pick a case to read it.</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-secondary hover:text-ink"
        >
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <ul className="custom-scrollbar max-h-64 overflow-y-auto py-1">
        {sorted.map((c) => (
          <li key={c.id}>
            <button
              onClick={() => onOpen(c)}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left hover:bg-secondary"
            >
              <GroupDot type={c.type} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{displayName(c.victimName)}</span>
                <span className="block text-xs text-ink-muted">
                  {caseTypeLabel(c.type)} · {formatCaseDate(c.date, 'short')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapLegend({
  counts,
  unmappedCount,
  compact,
}: {
  counts: Record<'death' | 'disappeared' | 'violence', number>;
  unmappedCount: number;
  compact: boolean;
}) {
  const [open, setOpen] = useState(!compact);
  useEffect(() => setOpen(!compact), [compact]);

  return (
    <div className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-md border border-line bg-card/95 text-ink shadow-md backdrop-blur-sm">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-6 px-3 py-2 text-left text-sm font-semibold"
      >
        Key
        <svg
          className={`h-3.5 w-3.5 text-ink-muted transition-transform ${open ? '' : 'rotate-180'}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeWidth={2.5} d="M6 15l6-6 6 6" />
        </svg>
      </button>
      {open && (
        <div className="border-t border-line px-3 pb-3 pt-2 text-sm">
          <ul className="space-y-1.5">
            {CASE_GROUP_ORDER.map((g) => (
              <li key={g} className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-full" style={{ background: CASE_GROUPS[g].color }} aria-hidden="true" />
                <span className="flex-1">{CASE_GROUPS[g].label}</span>
                <span className="tabular font-semibold">{counts[g].toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1.5 border-t border-line pt-2.5 text-xs text-ink-muted">
            <p className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full bg-ink-muted" aria-hidden="true" />
              Exact place recorded
            </p>
            <p className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full" style={{ boxShadow: 'inset 0 0 0 2.5px #57606B' }} aria-hidden="true" />
              County only, shown at county centre
            </p>
            <p className="flex items-center gap-2.5">
              <span className="relative h-3 w-3 rounded-full bg-ink ring-2 ring-death ring-offset-1 ring-offset-card" aria-hidden="true" />
              Group of cases, red ring includes deaths
            </p>
            {unmappedCount > 0 && <p className="pt-1">{unmappedCount} cases have no location and aren't on the map.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default MapView;
