import LoadFile from './LoadFile.jsx';

const PAGES = [['/', 'Map'], ['/fault-report', 'Fault report']];

export default function SiteHeader({ path, onLoaded }) {
  return (
    <header className="site-header">
      <p className="site-name">Live Vessel Map <span>a replay of past ship reports</span></p>
      <nav aria-label="Pages">
        {PAGES.map(([href, label]) => (
          <a key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      <LoadFile onLoaded={onLoaded} />
    </header>
  );
}
