import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscribeLiveEvents } from "./live-events";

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

describe("subscribeLiveEvents", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSource.opened = [];
    vi.stubGlobal("EventSource", FakeSource);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("refreshes once for a burst, and again after a reconnection", () => {
    const onChange = vi.fn();
    subscribeLiveEvents(onChange);
    const source = FakeSource.opened[0];
    source.emit("ready");
    vi.advanceTimersByTime(2_000);
    expect(onChange).not.toHaveBeenCalled();
    source.emit("crisis");
    source.emit("clinical.alert");
    vi.advanceTimersByTime(1_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    source.emit("ready");
    vi.advanceTimersByTime(1_000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("reopens a refused stream after a pause, and stops on unsubscribe", () => {
    const stop = subscribeLiveEvents(vi.fn());
    const first = FakeSource.opened[0];
    first.readyState = FakeSource.CLOSED;
    first.onerror?.();
    vi.advanceTimersByTime(30_000);
    expect(FakeSource.opened).toHaveLength(2);
    stop();
    expect(FakeSource.opened[1].closed).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(FakeSource.opened).toHaveLength(2);
  });
});
