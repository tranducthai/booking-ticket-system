const STEP_MS = 5 * 60_000;

/** `endDateFrom` for a public event list: only events that haven't ended. Rounded down so the server can cache the search. */
export const notEndedFrom = () => new Date(Math.floor(Date.now() / STEP_MS) * STEP_MS).toISOString();
