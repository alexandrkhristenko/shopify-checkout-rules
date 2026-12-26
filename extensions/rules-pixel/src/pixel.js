import {NOTICE_EVENT, readNotice} from '../../../shared/analytics.js';

const KEY = 'checkout-rules:notice';

/**
 * Sends two events: `notice_shown` when a checkout first has a bulky product, and `order_completed`
 * when the buyer places that order. They hold no personal data.
 * @param {{analytics: any, browser: any, settings: Record<string, any>}} api
 */
export function startPixel({analytics, browser, settings}) {
  /** @param {string} event @param {import('../../../shared/analytics.js').Notice} notice */
  const send = (event, {units, rules}) =>
    // Without a content type header and CORS, any server can receive the request.
    fetch(settings.endpoint, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      body: JSON.stringify({event, units, rules}),
    }).catch(() => {});

  // Storage calls are asynchronous, so the events wait for each other.
  let queue = Promise.resolve();
  const inOrder = (/** @type {() => Promise<void>} */ task) => {
    queue = queue.then(task).catch(() => {});
    return queue;
  };

  analytics.subscribe(NOTICE_EVENT, (/** @type {any} */ event) =>
    inOrder(async () => {
      const notice = readNotice(event.customData);
      if (!notice) return;
      if (notice.units === 0) {
        await browser.sessionStorage.removeItem(KEY);
        return;
      }
      const isFirst = !(await browser.sessionStorage.getItem(KEY));
      await browser.sessionStorage.setItem(KEY, JSON.stringify(notice));
      if (isFirst) await send('notice_shown', notice);
    }),
  );

  analytics.subscribe('checkout_completed', () =>
    inOrder(async () => {
      // The page after the payment can be a new one, so the notice comes from the storage.
      const stored = await browser.sessionStorage.getItem(KEY);
      if (!stored) return;
      await browser.sessionStorage.removeItem(KEY);
      const notice = readNotice(JSON.parse(stored));
      if (notice) await send('order_completed', notice);
    }),
  );
}
