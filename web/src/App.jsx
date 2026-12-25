import './styles/tokens.css';
import './styles/base.css';
import { useState } from 'react';
import SiteHeader from './components/SiteHeader.jsx';
import FaultReportPage from './faults/FaultReportPage.jsx';
import MapPage from './map/MapPage.jsx';

// The menu, and one of the two pages. The address decides which.
export default function App() {
  // `files` counts the files loaded here, so that the fault report is read again. `covers` is the time
  // and the area of the last one, where the map goes.
  const [loaded, setLoaded] = useState({ files: 0, covers: null });
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  return (
    <>
      <SiteHeader path={path} onLoaded={({ covers }) => setLoaded(({ files }) => ({ files: files + 1, covers }))} />
      {path === '/fault-report' ? <FaultReportPage filesLoaded={loaded.files} /> : <MapPage loaded={loaded.covers} />}
    </>
  );
}
