import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscribeLiveEvents } from "./live-events";

const { sockets, FakeSocket } = vi.hoisted(() => {
  type Listener = (...args: any[]) => void;
  const sockets: FakeSocket[] = [];
  class FakeSocket {
    listeners = new Map<string, Listener[]>();
    handshakes: unknown[] = [];
    connect = vi.fn(() => this.opts.auth((payload: unknown) => void this.handshakes.push(payload)));
    disconnect = vi.fn();
    constructor(readonly origin: string, readonly opts: { auth: (cb: (payload: unknown) => void) => void }) {
      sockets.push(this);
      this.connect();
    }
    on(type: string, listener: Listener) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    removeAllListeners() {
      this.listeners.clear();
    }
    emit(type: string, ...args: unknown[]) {
      for (const listener of this.listeners.get(type) ?? []) listener(...args);
    }
  }
  return { sockets, FakeSocket };
});

vi.mock("socket.io-client", () => ({ io: (origin: string, opts: any) => new FakeSocket(origin, opts) }));

class FakeSource {
  static CLOSED = 2;
  static opened: FakeSource[] = [];
  readyState = 1;
  closed = false;
  onerror: (() => void) | null = null;
  listeners = new Map<string, () => void>();
  constructor(readonly url: string) {
    FakeSource.opened.push(this);
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener);
  }
  emit(type: string) {
    this.listeners.get(type)?.();
  }
  close() {
    this.closed = true;
  }
}

const ticketFetch = () => {
  let n = 0;
  return vi.fn(async () => new Response(JSON.stringify({ ticket: `t${++n}` }), { status: 200, headers: { "content-type": "application/json" } }));
};

describe("subscribeLiveEvents", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sockets.length = 0;
    FakeSource.opened = [];
    vi.stubGlobal("EventSource", FakeSource);
    vi.stubGlobal("fetch", ticketFetch());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("connects the socket with a fresh ticket and refreshes once for a burst, without opening the stream", async () => {
    const onChange = vi.fn();
    subscribeLiveEvents(onChange);
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0];
    expect(fetch).toHaveBeenCalledWith("/api/realtime-ticket", expect.objectContaining({ method: "POST" }));
    expect(socket.handshakes).toEqual([{ ticket: "t1" }]);
    socket.emit("ready", { kind: "psychologist" });
    socket.emit("event", { id: 7, type: "crisis", ts: "2026-01-01T00:00:00.000Z", data: {} });
    socket.emit("event", { id: 8, type: "clinical.alert", ts: "2026-01-01T00:00:00.000Z", data: {} });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSource.opened).toHaveLength(0);
  });

  it("opens the stream after 10 s without ready, closes it on ready, and refreshes after a socket reconnection", async () => {
    const onChange = vi.fn();
    subscribeLiveEvents(onChange);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(FakeSource.opened).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSource.opened).toHaveLength(1);
    const source = FakeSource.opened[0];

    sockets[0].emit("ready", { kind: "psychologist" });
    expect(source.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onChange).not.toHaveBeenCalled();

    sockets[0].emit("disconnect", "transport close");
    sockets[0].emit("ready", { kind: "psychologist" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("stays on the stream while the socket is down for 10 s, then closes it once the socket is ready again", async () => {
    subscribeLiveEvents(vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    sockets[0].emit("ready", { kind: "parent" });
    sockets[0].emit("disconnect", "transport close");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(FakeSource.opened).toHaveLength(1);
    expect(FakeSource.opened[0].closed).toBe(false);
    sockets[0].emit("ready", { kind: "parent" });
    expect(FakeSource.opened[0].closed).toBe(true);
  });

  it("reconnects a server-initiated disconnect with a new ticket after a pause, and resumes from the last event id", async () => {
    subscribeLiveEvents(vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0];
    socket.emit("ready", { kind: "patient" });
    socket.emit("event", { id: 41, type: "notification", ts: "x", data: {} });
    socket.emit("session.expired", {});
    expect(socket.disconnect).toHaveBeenCalled();
    socket.emit("disconnect", "io server disconnect");

    await vi.advanceTimersByTimeAsync(999);
    expect(socket.connect).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(socket.handshakes[1]).toEqual({ ticket: "t2", lastEventId: 41 });
  });

  it("backs off while signed out (ticket 401): each retry waits longer and none loops", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    subscribeLiveEvents(vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0];
    expect(socket.handshakes).toEqual([{}]);

    for (let cycle = 0; cycle < 5; cycle++) {
      socket.emit("connect_error", new Error("unauthorized"));
      await vi.advanceTimersByTimeAsync(30_000);
    }
    // 1 + 2 + 4 + 8 + 16 s of growing pauses, then 30 s steps: far fewer than one attempt per second.
    expect(socket.connect.mock.calls.length).toBeLessThanOrEqual(7);
    expect(socket.connect.mock.calls.length).toBeGreaterThan(1);
  });

  it("unsubscribe closes the socket, the stream and every timer", async () => {
    const onChange = vi.fn();
    const stop = subscribeLiveEvents(onChange);
    await vi.advanceTimersByTimeAsync(0);
    sockets[0].emit("disconnect", "transport close");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(FakeSource.opened).toHaveLength(1);

    sockets[0].emit("event", { id: 1, type: "crisis", ts: "x", data: {} });
    stop();
    expect(sockets[0].disconnect).toHaveBeenCalled();
    expect(FakeSource.opened[0].closed).toBe(true);
    const connects = sockets[0].connect.mock.calls.length;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sockets[0].connect.mock.calls.length).toBe(connects);
    expect(FakeSource.opened).toHaveLength(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});
