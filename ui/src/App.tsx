import { NavLink, Outlet } from 'react-router-dom';
import { BrandIcon } from './components/BrandIcon';
import { ErrorToastHost } from './components/errorToast/ErrorToastHost';
import { ThemeToggle } from './components/ThemeToggle';

const NAV = [
  { to: '/jobs', label: 'Jobs' },
  { to: '/write', label: 'Write' },
  { to: '/import', label: 'Import' },
  { to: '/stats', label: 'Stats' },
  { to: '/discover', label: 'Discover' },
] as const;

export function App() {
  return (
    <div className="page">
      <header className="header">
        <div className="header-left">
          <BrandIcon />
          <div>
            <h1>JobScout</h1>
            <nav className="nav" aria-label="Main">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-link${isActive ? ' is-active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <Outlet />
      <ErrorToastHost />
    </div>
  );
}
