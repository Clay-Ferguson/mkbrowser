import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGlobalHighlightText, setGlobalHighlightText, watchDoubleEscape } from '../src/renderer/globalHighlight';

// The tests run under Node, so the few browser globals the module touches are stubbed.
// requestAnimationFrame never fires its callback: these tests cover when the highlight is
// cleared, not the DOM pass that paints it.
let deleteHighlight: ReturnType<typeof vi.fn>;
let stopWatching: () => void;
// Later tests start well after earlier ones, so a leftover single press never pairs up.
let base = 0;

beforeEach(() => {
  vi.useFakeTimers();
  base += 1_000_000;
  deleteHighlight = vi.fn();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', { body: {} });
  vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('CSS', { highlights: { delete: deleteHighlight } });
  stopWatching = watchDoubleEscape();
  setGlobalHighlightText('needle');
});

afterEach(() => {
  stopWatching();
  setGlobalHighlightText(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/**
 * Dispatches a keydown at `timeStamp` ms and returns the event. `effect` stands in for what
 * the press does elsewhere in the app; it runs after the keydown, before any timer.
 */
function press(
  timeStamp: number,
  { key = 'Escape', repeat = false, consumed = false, effect = () => {} } = {},
): Event {
  const e = new Event('keydown', { cancelable: true });
  Object.defineProperties(e, {
    key: { value: key },
    repeat: { value: repeat },
    timeStamp: { value: base + timeStamp },
  });
  if (consumed) e.preventDefault();
  window.dispatchEvent(e);
  effect();
  vi.runAllTimers();
  return e;
}

describe('double Escape clears the global highlight', () => {
  it('clears on the second press within two seconds, not the first', () => {
    press(1000);
    expect(getGlobalHighlightText()).toBe('needle');
    press(3000);
    expect(getGlobalHighlightText()).toBeNull();
    expect(deleteHighlight).toHaveBeenCalledWith('global-search');
  });

  it('ignores presses further apart, but counts the later one toward a new pair', () => {
    press(1000);
    press(3001);
    expect(getGlobalHighlightText()).toBe('needle');
    press(3500);
    expect(getGlobalHighlightText()).toBeNull();
  });

  it('does not count auto-repeat from holding the key down', () => {
    press(1000);
    press(1500, { repeat: true });
    press(1530, { repeat: true });
    expect(getGlobalHighlightText()).toBe('needle');
  });

  it('does not count other keys', () => {
    press(1000, { key: 'Enter' });
    press(1100);
    press(1200, { key: 'a' });
    expect(getGlobalHighlightText()).toBe('needle');
  });

  it('counts presses another handler consumed, and never consumes one itself', () => {
    press(1000, { consumed: true });
    const second = press(1200);
    expect(getGlobalHighlightText()).toBeNull();
    expect(second.defaultPrevented).toBe(false);
  });

  it('clears even when either press sets the highlight, as closing the Search dialog does', () => {
    setGlobalHighlightText(null);
    press(1000, { effect: () => setGlobalHighlightText('typed') });
    expect(getGlobalHighlightText()).toBe('typed');
    press(1200);
    expect(getGlobalHighlightText()).toBeNull();

    press(5000);
    press(5200, { effect: () => setGlobalHighlightText('typed') });
    expect(getGlobalHighlightText()).toBeNull();
  });

  it('needs two more presses after clearing', () => {
    press(1000);
    press(1200);
    setGlobalHighlightText('other');
    press(1400);
    expect(getGlobalHighlightText()).toBe('other');
    press(1600);
    expect(getGlobalHighlightText()).toBeNull();
  });
});
