// Line drawings for the menu and the buttons, on a square of 24 by 24. The text beside an icon says
// the same, so screen readers skip it.
const LINES = {
  map: 'M9 4 3.5 6.3v13.2L9 17.2l6 2.3 5.5-2.3V4L15 6.3 9 4Zm0 0v13.2m6-10.9v13.2',
  faults: 'M12 4.5 21 19.5H3l9-15Zm0 5.7v4.3m0 2.3v.1',
  load: 'M12 15.5v-11m0 0L7.5 9M12 4.5 16.5 9m-12 6.5v4h15v-4',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  larger: 'M14 4.5h5.5V10M10 19.5H4.5V14m15-9.5-6 6m-9 9 6-6',
  smaller: 'M19.5 10.5h-6v-6M4.5 13.5h6v6m3-9 6-6m-9 9-6 6',
  wholeArea: 'M4.5 9V4.5H9m6 0h4.5V9m0 6v4.5H15m-6 0H4.5V15',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  info: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Zm0 7.7v5m0-8.4v.1',
};

export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LINES[name]} />
    </svg>
  );
}
