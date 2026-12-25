import './styles/tokens.css';
import './styles/base.css';
import { useState } from 'react';
import SiteHeader from './components/SiteHeader.jsx';
import FaultReportPage from './faults/FaultReportPage.jsx';
import MapPage from './map/MapPage.jsx';

// The menu, and one of the two pages. The address decides which.
export default function App() {
  const [filesLoaded, setFilesLoaded] = useState(0); // The fault report is read again when this changes.
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  return (
    <>
      <SiteHeader path={path} onLoaded={() => setFilesLoaded((count) => count + 1)} />
      {path === '/fault-report' ? <FaultReportPage filesLoaded={filesLoaded} /> : <MapPage />}
    </>
  );
}
