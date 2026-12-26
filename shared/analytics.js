/** The checkout notice publishes this event, and the web pixel receives it. */
export const NOTICE_EVENT = 'checkout_rules:notice';

/** @typedef {'unit_limit' | 'delivery' | 'payment' | 'floor'} RuleName */
/** @typedef {{units: number, rules: RuleName[]}} Notice */

/** @type {RuleName[]} */
const RULE_NAMES = ['unit_limit', 'delivery', 'payment', 'floor'];

/**
 * @param {number} units
 * @param {ReturnType<typeof import('./delivery.js').activeRules>} rules
 * @returns {Notice}
 */
export function noticeOf(units, rules) {
  const isActive = {
    unit_limit: rules.maxUnits !== null,
    delivery: rules.delivery,
    payment: rules.payment,
    floor: rules.requireFloor,
  };
  return {units, rules: RULE_NAMES.filter((name) => isActive[name])};
}

/**
 * Anyone can publish a custom event from the browser, so only known values pass.
 * @param {any} data
 * @returns {Notice | null}
 */
export function readNotice(data) {
  if (!Number.isInteger(data?.units) || data.units < 0 || !Array.isArray(data.rules)) return null;
  return {units: data.units, rules: RULE_NAMES.filter((name) => data.rules.includes(name))};
}
