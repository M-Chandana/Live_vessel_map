import '../styles/header.css';
import Icon from './Icon.jsx';
import LoadFile from './LoadFile.jsx';

const PAGES = [
  { href: '/', label: 'Map', icon: 'map' },
  { href: '/fault-report', label: 'Fault report', icon: 'faults' },
];

// The menu of both pages: beside the page on a wide screen, above it on a narrow one.
export default function SiteHeader({ path, onLoaded }) {
  return (
    <header className="site-header">
      <a className="site-name" href="/">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" />
          <path d="M16 5 25 26 16 21 7 26Z" />
        </svg>
        Live Vessel Map
      </a>
      <nav aria-label="Pages">
        {PAGES.map(({ href, label, icon }) => (
          <a key={href} className="menu-item" href={href} aria-current={path === href ? 'page' : undefined}>
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </nav>
      <LoadFile onLoaded={onLoaded} hasMap={path !== '/fault-report'} />
    </header>
  );
}
