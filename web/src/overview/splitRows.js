// Where the loaded rows went. Every row is either used, or marked for one reason. `faults` are the
// entries of the fault report, which say how many rows each of them is about.
export function splitRows({ rows, marked }, faults) {
  const rowsOf = (type) => faults
    .filter((fault) => fault.type === type)
    .reduce((sum, fault) => sum + fault.rows, 0);
  const repeated = rowsOf('repeatedRows');
  const wrongClock = rowsOf('wrongTimeZone');
  return {
    loaded: rows,
    used: rows - marked,
    marked,
    repeated,
    wrongClock,
    unreadable: Math.max(marked - repeated - wrongClock, 0),
  };
}
