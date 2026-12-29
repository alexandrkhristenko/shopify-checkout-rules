import {parseStored} from './rules.js';

export const MIN_FLOOR = -5;
export const MAX_FLOOR = 200;

/** Cart metafields of the app, with their types. Shopify copies `floor` and `lift` to the order. */
export const ANSWER_TYPES = /** @type {const} */ ({
  floor: 'number_integer',
  lift: 'boolean',
  /** Set while a required floor is empty. The floor-check function looks for it. */
  floor_missing: 'boolean',
});

/** @typedef {Partial<Record<keyof typeof ANSWER_TYPES, string>>} Saved */

/**
 * @typedef {{type: 'removeCartMetafield', namespace: string, key: string}
 *   | {type: 'updateCartMetafield', metafield: {namespace: string, key: string, value: string, type: string}}} Change
 */
/** @typedef {{target: {type: string, id: string}, metafield: {key: string, value: string | number | boolean}}} AppMetafield */
/** @typedef {{id: string, quantity: number, merchandise: {product?: {id: string}}}} Line */

// Ids come both as a number and as gid://shopify/Product/1.
const numericId = (/** @type {string | undefined} */ id) => id?.split('/').pop();

/**
 * @param {Line[]} lines
 * @param {AppMetafield[]} appMetafields
 */
export function bulkyLines(lines, appMetafields) {
  const bulky = new Set(
    appMetafields
      .filter(
        ({target, metafield}) =>
          target.type === 'product' && metafield.key === 'bulky' && String(metafield.value) === 'true',
      )
      .map(({target}) => numericId(target.id)),
  );
  return lines.filter(({merchandise}) => bulky.has(numericId(merchandise.product?.id)));
}

export const unitsOf = (/** @type {Line[]} */ lines) =>
  lines.reduce((sum, {quantity}) => sum + quantity, 0);

/**
 * The rules that the functions apply, without the invalid ones.
 * @param {AppMetafield[]} appMetafields
 */
export function activeRules(appMetafields) {
  const stored = appMetafields.find(
    ({target, metafield}) => target.type === 'shop' && metafield.key === 'rules',
  );
  const {form} = parseStored(stored && String(stored.metafield.value));
  return {
    maxUnits: form.units ? Number(form.units) : null,
    delivery: form.delivery !== '',
    payment: form.payment !== '',
    requireFloor: form.requireFloor,
  };
}

/**
 * True when the buyer collects every bulky item, so nobody carries one to a floor.
 * @param {{
 *   targetedCartLines: {id: string}[],
 *   selectedDeliveryOption?: {handle: string},
 *   deliveryOptions: {handle: string, type: string}[],
 * }[]} groups
 * @param {Line[]} bulky
 */
export function isCollected(groups, bulky) {
  const ids = new Set(bulky.map(({id}) => id));
  const bulkyGroups = groups.filter(({targetedCartLines}) => targetedCartLines.some(({id}) => ids.has(id)));
  return (
    bulkyGroups.length > 0 &&
    bulkyGroups.every(({selectedDeliveryOption, deliveryOptions}) => {
      const selected = deliveryOptions.find(({handle}) => handle === selectedDeliveryOption?.handle);
      return selected?.type === 'pickup' || selected?.type === 'pickupPoint';
    })
  );
}

/**
 * @param {string} text
 * @returns {number | null}
 */
export function parseFloor(text) {
  if (text.trim() === '') return null;
  const floor = Number(text);
  return Number.isInteger(floor) && floor >= MIN_FLOOR && floor <= MAX_FLOOR ? floor : null;
}

/**
 * @param {AppMetafield[]} appMetafields
 * @param {'cart' | 'order'} owner
 * @returns {Saved}
 */
export function readSaved(appMetafields, owner) {
  return Object.fromEntries(
    appMetafields
      .filter(({target, metafield}) => target.type === owner && metafield.key in ANSWER_TYPES)
      .map(({metafield}) => [metafield.key, String(metafield.value)]),
  );
}

/**
 * @param {string} floor
 * @param {boolean} lift
 * @param {boolean} requireFloor
 * @returns {Saved}
 */
export function answersToSave(floor, lift, requireFloor) {
  const parsed = parseFloor(floor);
  if (parsed !== null) return {floor: String(parsed), lift: String(lift)};
  return requireFloor ? {floor_missing: 'true'} : {};
}

/**
 * Only the changes that lead from the saved answers to the wanted ones. Shopify returns an error
 * when it has nothing to remove.
 * @param {Saved} saved
 * @param {Saved} wanted
 * @returns {Change[]}
 */
export function changesBetween(saved, wanted) {
  /** @type {Change[]} */
  const changes = [];
  for (const key of /** @type {(keyof typeof ANSWER_TYPES)[]} */ (Object.keys(ANSWER_TYPES))) {
    const value = wanted[key];
    if (saved[key] === value) continue;
    changes.push(
      value === undefined
        ? {type: 'removeCartMetafield', namespace: '$app', key}
        : {
            type: 'updateCartMetafield',
            metafield: {namespace: '$app', key, value, type: ANSWER_TYPES[key]},
          },
    );
  }
  return changes;
}

/**
 * True when the product and shop metafields are there. They arrive together, after the cart ones.
 * @param {AppMetafield[]} appMetafields
 */
export function isLoaded(appMetafields) {
  return appMetafields.some(({target}) => target.type === 'shop');
}

/**
 * What to do with the saved answers when the checkout loads or changes.
 * @param {{
 *   isLoaded: boolean,
 *   needsFloor: boolean,
 *   asksFloor: boolean,
 *   requireFloor: boolean,
 *   hasSaved: boolean,
 *   hasTypedFloor: boolean,
 * }} state While `isLoaded` is false, every product looks small.
 * @returns {'save' | 'clear' | 'none'}
 */
export function syncAction(state) {
  if (!state.isLoaded) return 'none';
  if (!state.needsFloor) return state.hasSaved ? 'clear' : 'none';
  const hasSomethingToSave = state.requireFloor || state.hasTypedFloor;
  return state.asksFloor && !state.hasSaved && hasSomethingToSave ? 'save' : 'none';
}
