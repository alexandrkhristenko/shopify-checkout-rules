import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {startPixel} from '../extensions/rules-pixel/src/pixel.js';
import {NOTICE_EVENT, noticeOf, readNotice} from '../shared/analytics.js';

test('noticeOf names the active rules', () => {
  const rules = {maxUnits: 3, delivery: false, payment: true, requireFloor: true};
  expect(noticeOf(2, rules)).toEqual({units: 2, rules: ['unit_limit', 'payment', 'floor']});
});

test('readNotice lets only known values through', () => {
  expect(readNotice({units: 1, rules: ['floor', 'x'], email: 'a@example.com'})).toEqual({
    units: 1,
    rules: ['floor'],
  });
  for (const data of [undefined, null, {}, {units: '1', rules: []}, {units: -1, rules: []}, {units: 1}]) {
    expect(readNotice(data)).toBe(null);
  }
});

describe('pixel', () => {
  let storage;
  let sent;

  /** A new page: the storage stays, the pixel starts again. */
  function openPage() {
    const handlers = {};
    const sessionStorage = {
      getItem: async (key) => storage.get(key) ?? null,
      setItem: async (key, value) => void storage.set(key, value),
      removeItem: async (key) => void storage.delete(key),
    };
    startPixel({
      analytics: {subscribe: (name, handler) => (handlers[name] = handler)},
      browser: {sessionStorage},
      settings: {endpoint: 'https://example.com/events'},
    });
    return {
      notice: (units, rules = ['floor']) => handlers[NOTICE_EVENT]({customData: {units, rules}}),
      complete: () => handlers.checkout_completed({data: {checkout: {email: 'a@example.com'}}}),
    };
  }

  beforeEach(() => {
    storage = new Map();
    sent = [];
    vi.stubGlobal('fetch', async (url, {body}) => {
      expect(url).toBe('https://example.com/events');
      sent.push(JSON.parse(body));
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  test('reports the notice once, and the order with the latest number of units', async () => {
    await openPage().notice(1);
    const page = openPage();
    await page.notice(1);
    await page.notice(2);
    await openPage().complete();
    await openPage().complete();
    expect(sent).toEqual([
      {event: 'notice_shown', units: 1, rules: ['floor']},
      {event: 'order_completed', units: 2, rules: ['floor']},
    ]);
  });

  test('does not report orders without a bulky product', async () => {
    const page = openPage();
    await page.notice(0);
    await page.complete();
    expect(sent).toEqual([]);
    await page.notice(1);
    await page.notice(0);
    await page.complete();
    expect(sent.map(({event}) => event)).toEqual(['notice_shown']);
  });

  test('keeps the order of events that come together', async () => {
    const page = openPage();
    await Promise.all([page.notice(1), page.notice(3), page.complete()]);
    expect(sent.map(({event, units}) => [event, units])).toEqual([
      ['notice_shown', 1],
      ['order_completed', 3],
    ]);
  });

  test('goes on when the address does not answer', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('Offline');
    });
    const page = openPage();
    await page.notice(1);
    await page.complete();
    expect(storage.size).toBe(0);
  });
});
