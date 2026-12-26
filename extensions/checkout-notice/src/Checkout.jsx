import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {NOTICE_EVENT, noticeOf} from '../../../shared/analytics.js';
import {
  MAX_FLOOR,
  MIN_FLOOR,
  activeRules,
  answersToSave,
  bulkyUnits,
  changesBetween,
  isLoaded,
  isPickup,
  parseFloor,
  readSaved,
  syncAction,
} from '../../../shared/delivery.js';

export default async () => {
  render(<Notice />, document.body);
};

/** @param {Event} event */
const fieldOf = (event) => /** @type {{value: string, checked: boolean} & EventTarget} */ (event.currentTarget);

/** Saves run one after another, so that a slow one cannot overwrite a newer one. */
let queue = Promise.resolve();

/** @param {import('../../../shared/delivery.js').Saved} wanted */
function saveAnswers(wanted) {
  const done = queue.then(async () => {
    for (const change of changesBetween(readSaved(shopify.appMetafields.value, 'cart'), wanted)) {
      const result = await shopify.applyMetafieldChange(change);
      if (result.type === 'error') throw new Error(result.message);
    }
  });
  queue = done.catch(() => {});
  return done;
}

function Notice() {
  const {translate} = shopify.i18n;
  const appMetafields = shopify.appMetafields.value;
  const saved = readSaved(appMetafields, 'cart');
  const [floor, setFloor] = useState(saved.floor ?? '');
  const [lift, setLift] = useState(saved.lift === 'true');
  const [showError, setShowError] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const rules = activeRules(appMetafields);
  const units = bulkyUnits(shopify.lines.value, appMetafields);
  const hasBulky = units > 0;
  const {canSetCartMetafields, canDeleteCartMetafield} = shopify.instructions.value.metafields;
  const canSave = canSetCartMetafields && canDeleteCartMetafield;
  const needsFloor = hasBulky && !isPickup(shopify.deliveryGroups.value);
  // Before the merchant saves the rules, orders have no fields for the answers.
  const asksFloor = needsFloor && canSave && isLoaded(appMetafields);

  const save = (/** @type {string} */ nextFloor, /** @type {boolean} */ nextLift) =>
    saveAnswers(answersToSave(nextFloor, nextLift, rules.requireFloor)).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );

  const action = syncAction({
    isLoaded: isLoaded(appMetafields),
    asksFloor,
    needsFloor,
    requireFloor: rules.requireFloor,
    hasSaved: Object.keys(saved).length > 0,
    hasTypedFloor: parseFloor(floor) !== null,
  });
  useEffect(() => {
    if (action === 'none' || !canSave) return;
    // The buyer did not ask for this save, so a failure is not theirs to fix.
    saveAnswers(action === 'save' ? answersToSave(floor, lift, rules.requireFloor) : {}).catch(() => {});
  }, [action, canSave]);

  const notice = isLoaded(appMetafields) ? JSON.stringify(noticeOf(units, rules)) : null;
  useEffect(() => {
    if (notice) shopify.analytics.publish(NOTICE_EVENT, JSON.parse(notice)).catch(() => {});
  }, [notice]);

  if (!hasBulky) return null;

  return (
    <s-section heading={translate('checkout.heading')}>
      <s-stack gap="base">
        <s-unordered-list>
          {rules.maxUnits !== null && (
            <s-list-item>{translate('checkout.limit', {count: rules.maxUnits})}</s-list-item>
          )}
          {rules.delivery && <s-list-item>{translate('checkout.delivery')}</s-list-item>}
          {rules.payment && <s-list-item>{translate('checkout.payment')}</s-list-item>}
        </s-unordered-list>
        {asksFloor && (
          <s-stack gap="base">
            <s-number-field
              label={translate(rules.requireFloor ? 'checkout.floor' : 'checkout.floorOptional')}
              min={MIN_FLOOR}
              max={MAX_FLOOR}
              step={1}
              value={floor}
              error={
                showError
                  ? translate('checkout.floorError', {min: MIN_FLOOR, max: MAX_FLOOR})
                  : undefined
              }
              onInput={(event) => {
                setFloor(fieldOf(event).value);
                setShowError(false);
              }}
              onChange={(event) => {
                const {value} = fieldOf(event);
                setFloor(value);
                setShowError(value.trim() !== '' && parseFloor(value) === null);
                save(value, lift);
              }}
            />
            <s-text color="subdued">{translate('checkout.floorHelp')}</s-text>
            <s-checkbox
              label={translate('checkout.lift')}
              checked={lift}
              onChange={(event) => {
                const {checked} = fieldOf(event);
                setLift(checked);
                save(floor, checked);
              }}
            />
          </s-stack>
        )}
        {saveFailed && <s-banner tone="critical">{translate('checkout.saveError')}</s-banner>}
      </s-stack>
    </s-section>
  );
}
