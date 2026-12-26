import {bulkyUnits, readSaved} from './delivery.js';

/**
 * The same details on the Thank you and Order status pages.
 * @param {{
 *   lines: import('./delivery.js').Line[],
 *   appMetafields: import('./delivery.js').AppMetafield[],
 *   owner: 'cart' | 'order',
 *   translate: (key: string, options?: Record<string, string>) => string,
 * }} props
 */
export function OrderDetails({lines, appMetafields, owner, translate}) {
  if (bulkyUnits(lines, appMetafields) === 0) return null;
  const {floor, lift} = readSaved(appMetafields, owner);
  return (
    <s-section heading={translate('order.heading')}>
      {floor !== undefined ? (
        <s-stack gap="small">
          <s-text>{translate('order.floor', {floor})}</s-text>
          <s-text>{translate(lift === 'true' ? 'order.liftYes' : 'order.liftNo')}</s-text>
          <s-text color="subdued">{translate('order.planned')}</s-text>
        </s-stack>
      ) : (
        <s-text>{translate('order.missing')}</s-text>
      )}
    </s-section>
  );
}
