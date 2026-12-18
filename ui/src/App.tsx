import type { ComponentType } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { BrandIcon } from './components/BrandIcon';
import { ErrorToastHost } from './components/errorToast/ErrorToastHost';
import {
  BriefcaseIcon,
  ChartIcon,
  CompassIcon,
  PenIcon,
  UploadIcon,
} from './components/NavIcons';
import { ThemeToggle } from './components/ThemeToggle';

type NavItem = { to: string; label: string; icon: ComponentType };

const NAV: readonly NavItem[] = [
  { to: '/jobs', label: 'Jobs', icon: BriefcaseIcon },
  { to: '/write', label: 'Write', icon: PenIcon },
  { to: '/import', label: 'Import', icon: UploadIcon },
  { to: '/stats', label: 'Stats', icon: ChartIcon },
  { to: '/discover', label: 'Discover', icon: CompassIcon },
];

// App shell: left sidebar (brand, page nav, theme toggle) beside the routed page.
// Collapses into a top bar on narrow screens via CSS.
export function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <BrandIcon />
          <h1 className="sidebar-wordmark">JobScout</h1>
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          <p className="sidebar-nav-label">Workspace</p>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `nav-link${isActive ? ' is-active' : ''}`
              }
            >
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-label">Theme</span>
          <ThemeToggle />
        </div>
      </aside>

      <main className="app-main">
        <div className="app-content">
          <Outlet />
        </div>
      </main>
      <ErrorToastHost />
    </div>
  );
}
