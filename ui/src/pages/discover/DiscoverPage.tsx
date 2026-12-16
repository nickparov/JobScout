import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  discoverRepository,
  type DiscoveryLocationMode,
} from '../../infrastructure/DiscoverRepository';
import { LocationModePicker } from './components/LocationModePicker';
import { RecentDiscovers } from './components/RecentDiscovers';

const LOCATION_MODE_KEY = 'jobscout.discover.locationMode';
const TARGET_LIMIT_KEY = 'jobscout.discover.targetLimit';

function readStoredLocationMode(): DiscoveryLocationMode {
  const stored = sessionStorage.getItem(LOCATION_MODE_KEY);
  if (
    stored === 'CHICAGO' ||
    stored === 'US_REMOTE' ||
    stored === 'US_HYBRID'
  ) {
    return stored;
  }
  return 'CHICAGO';
}

function readStoredTargetLimit(): number | undefined {
  const raw = sessionStorage.getItem(TARGET_LIMIT_KEY);
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function DiscoverPage() {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(50);
  const [locationMode, setLocationMode] = useState<DiscoveryLocationMode>(
    readStoredLocationMode
  );
  const [activeDiscoverId, setActiveDiscoverId] = useState<string | null>(null);
  const [targetLimit, setTargetLimit] = useState<number | undefined>(
    readStoredTargetLimit
  );

  // Find a live discover on load so Start/Stop reflects in-progress work.
  const hydrateQuery = useQuery({
    queryKey: ['discovers', 'hydrate-active'],
    queryFn: () => discoverRepository.listDiscovers(20),
  });

  useEffect(() => {
    const live = hydrateQuery.data?.find(
      (item) => item.status === 'running' || item.status === 'cancelling'
    );
    if (live) setActiveDiscoverId(live.id);
  }, [hydrateQuery.data]);

  const activeDiscoverQuery = useQuery({
    queryKey: ['discovers', activeDiscoverId],
    queryFn: () => discoverRepository.getDiscover(activeDiscoverId!),
    enabled: Boolean(activeDiscoverId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'running' || status === 'cancelling' ? 1000 : false;
    },
  });

  const activeDiscover = activeDiscoverQuery.data ?? null;

  useEffect(() => {
    sessionStorage.setItem(LOCATION_MODE_KEY, locationMode);
  }, [locationMode]);

  useEffect(() => {
    if (targetLimit !== undefined) {
      sessionStorage.setItem(TARGET_LIMIT_KEY, String(targetLimit));
    }
  }, [targetLimit]);

  const startMutation = useMutation({
    mutationFn: async () => {
      const { id } = await discoverRepository.start(limit, locationMode);
      return discoverRepository.getDiscover(id);
    },
    onSuccess: (snapshot) => {
      setTargetLimit(limit);
      setActiveDiscoverId(snapshot.id);
      void queryClient.invalidateQueries({ queryKey: ['discovers'] });
    },
  });

  const stopMutation = useMutation({
    mutationFn: (id: string) => discoverRepository.cancel(id),
    onSuccess: (snapshot) => {
      setActiveDiscoverId(snapshot.id);
      void queryClient.invalidateQueries({ queryKey: ['discovers'] });
    },
  });

  const starting = startMutation.isPending;
  const stopping = stopMutation.isPending;
  const busy =
    starting ||
    activeDiscover?.status === 'running' ||
    activeDiscover?.status === 'cancelling';
  const canStop = activeDiscover?.status === 'running' && !stopping;

  return (
    <div className="ops-page">
      <header className="ops-page-header">
        <h2 className="import-title">Discover</h2>
        <p className="import-help">
          Pull new eligible jobs from every board source. Autopilot stays
          CLI-only: <code>npm run jobs:auto-apply</code>.
        </p>
      </header>

      <section className="ops-setup-panel">
        <LocationModePicker
          value={locationMode}
          disabled={busy}
          onChange={setLocationMode}
        />

        <div className="ops-setup-row">
          <div className="ops-field">
            <label className="ops-field-label" htmlFor="discover-limit">
              Max new jobs
            </label>
            <input
              id="discover-limit"
              type="number"
              min={1}
              max={5000}
              value={limit}
              disabled={busy}
              onChange={(e) => setLimit(Number(e.target.value) || 1)}
            />
            <p className="ops-field-hint muted">
              Stop once this many new jobs are inserted.
            </p>
          </div>

          <div className="ops-actions">
            <button
              type="button"
              className="primary ops-start-btn"
              disabled={busy || limit < 1}
              onClick={() => startMutation.mutate()}
            >
              {starting
                ? 'Starting…'
                : busy
                  ? 'Discovering…'
                  : 'Start discover'}
            </button>
            <button
              type="button"
              className="danger"
              disabled={!canStop || !activeDiscover}
              onClick={() => {
                if (activeDiscover) stopMutation.mutate(activeDiscover.id);
              }}
            >
              {activeDiscover?.status === 'cancelling' || stopping
                ? 'Stopping…'
                : 'Stop'}
            </button>
          </div>
        </div>
      </section>

      <RecentDiscovers targetLimit={targetLimit} />
    </div>
  );
}
