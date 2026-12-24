import { useState } from 'react';
import SiteHeader from './components/SiteHeader.jsx';
import FaultReportPage from './faults/FaultReportPage.jsx';
import MapPage from './map/MapPage.jsx';

export default function App() {
  const [loads, setLoads] = useState(0); // Files loaded on this page. The report is read again after each.
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return (
    <>
      <SiteHeader path={path} onLoaded={() => setLoads((count) => count + 1)} />
      {path === '/fault-report' ? <FaultReportPage loads={loads} /> : <MapPage />}
    </>
  );
}
