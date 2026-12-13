import type { ReactNode } from 'react';

type RunHistoryLayoutProps = {
  sidebar: ReactNode;
  main: ReactNode;
};

/** Master-detail shell: run list sidebar + selected run main pane. */
export function RunHistoryLayout({ sidebar, main }: RunHistoryLayoutProps) {
  return (
    <div className="run-history-layout">
      <aside className="run-history-sidebar">{sidebar}</aside>
      <section className="run-history-main">{main}</section>
    </div>
  );
}
