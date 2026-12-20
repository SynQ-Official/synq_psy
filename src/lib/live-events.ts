import { io, type Socket } from "socket.io-client";

/**
 * Calls `onChange` (at most once a second) when the live channel reports something new, and after a reconnection, since
 * events may have been missed. The channel is a socket.io connection authenticated by a single-use ticket from the
 * same-origin POST /api/realtime-ticket. The SSE stream (`url`) is the fallback: it opens when the socket has not been
 * ready for 10 s and closes again once the socket is ready. Both are reconnected with a growing pause, so a signed-out
 * browser does not loop. The screens keep their own polling: this only makes them quicker. Returns the unsubscribe
 * function, which closes the socket, the stream and every timer.
 */

const EVENTS = ["clinical.alert", "crisis", "notification", "report.ready"];
const DEBOUNCE_MS = 1_000;
const FALLBACK_MS = 10_000;
const REOPEN_MS = 30_000;
const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const TICKET_URL = "/api/realtime-ticket";

/** Socket origin: NEXT_PUBLIC_REALTIME_URL, else the origin of the API, else the local API. */
function socketOrigin(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_REALTIME_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").origin;
  } catch {
    return "http://localhost:5000";
  }
}

async function fetchTicket(): Promise<string | undefined> {
  const res = await fetch(TICKET_URL, { method: "POST", cache: "no-store" });
  if (!res.ok) return undefined;
  return ((await res.json()) as { ticket?: string }).ticket;
}

export function subscribeLiveEvents(onChange: () => void, url = "/api/events"): () => void {
  let stopped = false;
  let socketReady = false;
  let connected = false;
  let attempts = 0;
  let lastId: number | undefined;
  let source: EventSource | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let reopen: ReturnType<typeof setTimeout> | undefined;
  let fallback: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const changed = () => {
    if (stopped) return;
    debounce ??= setTimeout(() => {
      debounce = undefined;
      onChange();
    }, DEBOUNCE_MS);
  };
  const onReady = () => {
    if (connected) changed();
    connected = true;
  };
  const closeSource = () => {
    source?.close();
    source = undefined;
    clearTimeout(reopen);
  };
  const openSource = () => {
    clearTimeout(reopen);
    if (stopped || socketReady || source) return;
    source = new EventSource(url);
    source.addEventListener("ready", onReady);
    for (const type of EVENTS) source.addEventListener(type, changed);
    source.onerror = () => {
      if (source?.readyState !== EventSource.CLOSED) return;
      source = undefined;
      reopen = setTimeout(openSource, REOPEN_MS);
    };
  };
  // Starts the stream when the socket has not been ready for FALLBACK_MS.
  const arm = () => {
    if (!stopped && !socketReady && !source && !fallback) {
      fallback = setTimeout(() => {
        fallback = undefined;
        openSource();
      }, FALLBACK_MS);
    }
  };
  // socket.io does not reconnect a socket the server dropped, nor one refused at the handshake: reconnect after a pause that grows.
  const scheduleReconnect = () => {
    if (stopped || retry) return;
    const delay = Math.min(RECONNECT_MIN_MS * 2 ** attempts, RECONNECT_MAX_MS);
    attempts++;
    retry = setTimeout(() => {
      retry = undefined;
      socket.connect();
    }, delay);
  };
  const lost = () => {
    socketReady = false;
    arm();
    scheduleReconnect();
  };

  // A new ticket on every (re)connection; a failed ticket is sent as an empty handshake, which the server refuses.
  const socket: Socket = io(socketOrigin(), {
    forceNew: true,
    reconnection: false,
    auth: (cb) => {
      void fetchTicket()
        .catch(() => undefined)
        .then((ticket) => {
          if (!stopped) cb(ticket ? { ticket, lastEventId: lastId } : {});
        });
    },
  });
  socket.on("ready", () => {
    socketReady = true;
    attempts = 0;
    clearTimeout(fallback);
    clearTimeout(retry);
    fallback = retry = undefined;
    closeSource();
    onReady();
  });
  socket.on("event", (event: { id?: number }) => {
    if (typeof event?.id === "number") lastId = event.id;
    changed();
  });
  // The server drops the socket right after this; the disconnect handler then reconnects with a new ticket.
  socket.on("session.expired", () => socket.disconnect());
  socket.on("disconnect", lost);
  socket.on("connect_error", lost);
  arm();

  return () => {
    stopped = true;
    socket.removeAllListeners();
    socket.disconnect();
    closeSource();
    clearTimeout(debounce);
    clearTimeout(fallback);
    clearTimeout(retry);
  };
}
