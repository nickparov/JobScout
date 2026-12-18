import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { JobDto } from '../../../infrastructure/JobRepository';

type JobRowActionsProps = {
  job: JobDto;
  busy: boolean;
  /** Open apply URL (if any) and mark submitted. */
  onApply: (job: JobDto) => void;
  /** Copy apply URL to the clipboard. */
  onCopy: (job: JobDto) => void;
  /** Mark submitted without opening a URL. */
  onMark: (job: JobDto) => void;
  onUnmark: (job: JobDto) => void;
  onRemove: (job: JobDto) => void;
};

function ExternalLinkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 4h6v6" />
      <path d="M10 14L20 4" />
      <path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      aria-hidden="true"
      fill="currentColor"
    >
      <circle cx="12" cy="5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="19" r="1.75" />
    </svg>
  );
}

export function JobRowActions({
  job,
  busy,
  onApply,
  onCopy,
  onMark,
  onUnmark,
  onRemove,
}: JobRowActionsProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const applied = job.status === 'SUBMITTED';
  const canApply = !busy && !applied && Boolean(job.applicationUrl);

  useLayoutEffect(() => {
    if (!open || !menuBtnRef.current || !menuRef.current) {
      setMenuPos(null);
      return;
    }

    const btn = menuBtnRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const gap = 4;
    let top = btn.bottom + gap;
    let left = btn.right - menu.width;

    if (top + menu.height > window.innerHeight - 8) {
      top = btn.top - menu.height - gap;
    }
    if (left < 8) left = 8;
    if (left + menu.width > window.innerWidth - 8) {
      left = window.innerWidth - menu.width - 8;
    }

    setMenuPos({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    function handleRepositionClose() {
      setOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleRepositionClose);
    window.addEventListener('scroll', handleRepositionClose, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleRepositionClose);
      window.removeEventListener('scroll', handleRepositionClose, true);
    };
  }, [open]);

  return (
    <div className="actions-inner" ref={rootRef}>
      <button
        type="button"
        className="action-icon-btn action-icon-btn-apply"
        disabled={!canApply}
        aria-label="Apply"
        title="Apply"
        onClick={() => onApply(job)}
      >
        <ExternalLinkIcon />
      </button>

      <div className="actions-menu-wrap">
        <button
          ref={menuBtnRef}
          type="button"
          className="action-icon-btn"
          disabled={busy}
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          title="More"
          onClick={() => setOpen((prev) => !prev)}
        >
          <MoreIcon />
        </button>

        {open ? (
          <div
            ref={menuRef}
            className="actions-menu"
            id={menuId}
            role="menu"
            style={
              menuPos
                ? { top: menuPos.top, left: menuPos.left, visibility: 'visible' }
                : { visibility: 'hidden' }
            }
          >
            <button
              type="button"
              role="menuitem"
              className="actions-menu-item"
              disabled={busy || !job.applicationUrl}
              onClick={() => {
                setOpen(false);
                onCopy(job);
              }}
            >
              Copy
            </button>
            {applied ? (
              <button
                type="button"
                role="menuitem"
                className="actions-menu-item"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  onUnmark(job);
                }}
              >
                Unmark
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                className="actions-menu-item"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  onMark(job);
                }}
              >
                Mark applied
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="actions-menu-item danger"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                onRemove(job);
              }}
            >
              Remove
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
