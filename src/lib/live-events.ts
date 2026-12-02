/**
 * Calls `onChange` (at most once a second) when the live stream reports something new, and after a reconnection, since
 * events may have been missed. The browser reconnects a dropped stream itself; a refused one is reopened after a pause.
 * The screens keep their own polling: this only makes them quicker. Returns the unsubscribe function.
 */

const EVENTS = ["clinical.alert", "crisis", "notification", "report.ready"];
const DEBOUNCE_MS = 1_000;
const REOPEN_MS = 30_000;

export function subscribeLiveEvents(onChange: () => void, url = "/api/events"): () => void {
  let source: EventSource | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  let connected = false;

  const changed = () => {
    debounce ??= setTimeout(() => {
      debounce = undefined;
      onChange();
    }, DEBOUNCE_MS);
  };
  const open = () => {
    source = new EventSource(url);
    source.addEventListener("ready", () => {
      if (connected) changed();
      connected = true;
    });
    for (const type of EVENTS) source.addEventListener(type, changed);
    source.onerror = () => {
      if (source?.readyState !== EventSource.CLOSED) return;
      clearTimeout(reopen);
      reopen = setTimeout(open, REOPEN_MS);
    };
  };

  open();
  return () => {
    source?.close();
    clearTimeout(debounce);
    clearTimeout(reopen);
  };
}
