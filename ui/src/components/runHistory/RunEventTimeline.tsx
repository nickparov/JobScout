import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type UIEvent,
} from 'react';
import { formatRunWhen } from './formatRunWhen';
import type { RunHistoryEvent } from './types';

const VISIBLE_COUNT = 12;
/** Collapsed card height — used for closed rows and spacer math. */
const COLLAPSED_HEIGHT_PX = 72;
const ROW_GAP_PX = 10;
const COLLAPSED_SLOT_PX = COLLAPSED_HEIGHT_PX + ROW_GAP_PX;
/** Fallback until an expanded row is measured. */
const EXPANDED_ESTIMATE_PX = 260;

type RunEventTimelineProps = {
  events: RunHistoryEvent[];
  /** While true, keep the viewport pinned to the newest events as they append. */
  followLatest?: boolean;
};

function slotHeight(
  eventId: string,
  expandedIds: ReadonlySet<string>,
  measuredHeights: ReadonlyMap<string, number>
): number {
  if (!expandedIds.has(eventId)) return COLLAPSED_SLOT_PX;
  const measured = measuredHeights.get(eventId);
  return (measured ?? EXPANDED_ESTIMATE_PX) + ROW_GAP_PX;
}

/** Scrollable run events: collapsed by default, expand for full height. */
export function RunEventTimeline({
  events,
  followLatest = false,
}: RunEventTimelineProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const followLatestRef = useRef(followLatest);
  followLatestRef.current = followLatest;
  const [startIndex, setStartIndex] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [measuredHeights, setMeasuredHeights] = useState<Map<string, number>>(
    () => new Map()
  );

  const eventsSignature = `${events.length}:${events[0]?.id ?? ''}:${events[events.length - 1]?.id ?? ''}`;

  // Finished / filtered lists: jump back to the top when the event set changes.
  // Releasing followLatest must not yank scroll — leave the user at the bottom.
  useEffect(() => {
    if (followLatestRef.current) return;
    const node = listRef.current;
    if (node) node.scrollTop = 0;
    setStartIndex(0);
    setExpandedIds(new Set());
    setMeasuredHeights(new Map());
  }, [eventsSignature]);

  const offsets = useMemo(() => {
    const starts: number[] = new Array(events.length + 1);
    starts[0] = 0;
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i] as RunHistoryEvent;
      starts[i + 1] =
        (starts[i] as number) +
        slotHeight(event.id, expandedIds, measuredHeights);
    }
    return starts;
  }, [events, expandedIds, measuredHeights]);

  const totalHeight = offsets[events.length] ?? 0;

  // Live runs: pin the virtual window and scroll position to the newest lines.
  useLayoutEffect(() => {
    if (!followLatest || events.length === 0) return;
    const bottomStart = Math.max(0, events.length - VISIBLE_COUNT);
    setStartIndex((current) => (current === bottomStart ? current : bottomStart));
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [followLatest, eventsSignature, totalHeight, events.length]);

  const findStartIndex = useCallback(
    (scrollTop: number) => {
      let lo = 0;
      let hi = events.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi + 1) / 2);
        if ((offsets[mid] as number) <= scrollTop) lo = mid;
        else hi = mid - 1;
      }
      return Math.max(0, Math.min(lo, Math.max(0, events.length - VISIBLE_COUNT)));
    },
    [events.length, offsets]
  );

  const updateWindow = useCallback(
    (scrollTop: number) => {
      const next = findStartIndex(scrollTop);
      setStartIndex((current) => (current === next ? current : next));
    },
    [findStartIndex]
  );

  const handleScroll = useCallback(
    (event: UIEvent<HTMLOListElement>) => {
      updateWindow(event.currentTarget.scrollTop);
    },
    [updateWindow]
  );

  const toggleExpanded = useCallback((eventId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
    setMeasuredHeights((current) => {
      if (!current.has(eventId)) return current;
      const next = new Map(current);
      next.delete(eventId);
      return next;
    });
  }, []);

  const bindMeasureRef = useCallback(
    (eventId: string, expanded: boolean) => (node: HTMLLIElement | null) => {
      if (!node || !expanded) return;
      const height = node.offsetHeight;
      setMeasuredHeights((current) => {
        if (current.get(eventId) === height) return current;
        const next = new Map(current);
        next.set(eventId, height);
        return next;
      });
    },
    []
  );

  const visibleEvents = useMemo(
    () => events.slice(startIndex, startIndex + VISIBLE_COUNT),
    [events, startIndex]
  );

  const topSpacerPx = offsets[startIndex] ?? 0;
  const afterVisibleIndex = startIndex + visibleEvents.length;
  const bottomSpacerPx = Math.max(
    0,
    totalHeight - (offsets[afterVisibleIndex] ?? totalHeight)
  );

  if (events.length === 0) {
    return <p className="muted">No events match the current filters.</p>;
  }

  return (
    <ol
      ref={listRef}
      className="run-history-timeline"
      onScroll={handleScroll}
    >
      {topSpacerPx > 0 ? (
        <li
          className="run-history-event-spacer"
          style={{ height: topSpacerPx }}
          aria-hidden="true"
        />
      ) : null}

      {visibleEvents.map((event, index) => {
        const absoluteIndex = startIndex + index;
        const expanded = expandedIds.has(event.id);
        const isLast =
          absoluteIndex === events.length - 1 && bottomSpacerPx === 0;
        return (
          <li
            key={event.id}
            ref={bindMeasureRef(event.id, expanded)}
            className={`run-history-event run-history-event--${event.level}${expanded ? ' is-expanded' : ' is-collapsed'}`}
            style={{
              height: expanded ? 'auto' : COLLAPSED_HEIGHT_PX,
              marginBottom: isLast ? 0 : ROW_GAP_PX,
            }}
          >
            <button
              type="button"
              className="run-history-event-toggle"
              aria-expanded={expanded}
              onClick={() => toggleExpanded(event.id)}
            >
              <span className="run-history-event-chevron" aria-hidden="true">
                {expanded ? '▾' : '▸'}
              </span>
              <span className="run-history-event-head">
                <span className="run-history-event-seq">#{event.seq}</span>
                <span className="run-history-event-type">{event.title}</span>
                {event.subtitle ? (
                  <span className="muted">{event.subtitle}</span>
                ) : null}
                <span className="muted run-history-event-when">
                  {formatRunWhen(event.createdAt)}
                </span>
              </span>
            </button>
            <p className="run-history-event-message">{event.message}</p>
            {expanded && event.payload ? (
              <pre className="run-history-event-payload">
                {JSON.stringify(event.payload, null, 2)}
              </pre>
            ) : null}
          </li>
        );
      })}

      {bottomSpacerPx > 0 ? (
        <li
          className="run-history-event-spacer"
          style={{ height: bottomSpacerPx }}
          aria-hidden="true"
        />
      ) : null}
    </ol>
  );
}
