// Same rules as crates/rules/src/lib.rs.
export const MAX_NAMES = 20;
const MAX_UNITS = 2147483647;

/** @typedef {{max_units?: number, hidden_delivery?: string[], hidden_payment?: string[], require_floor?: boolean}} Rules */
/** @typedef {{units: string, delivery: string, payment: string, requireFloor: boolean}} Form Names are typed one per line */
/** @typedef {{units?: string, delivery?: string, payment?: string}} FormErrors */

/** @param {string} text */
function toNames(text) {
  /** @type {Map<string, string>} */
  const names = new Map();
  for (const line of text.split('\n')) {
    const name = line.trim();
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

const isUnits = (/** @type {unknown} */ value) =>
  Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_UNITS;

/**
 * An empty field turns its rule off, so the rule is left out of the result.
 * @param {Form} form
 * @returns {{rules: Rules, errors: FormErrors, valid: boolean}}
 */
export function validateForm(form) {
  /** @type {Rules} */
  const rules = {};
  /** @type {FormErrors} */
  const errors = {};

  if (form.units.trim()) {
    const units = Number(form.units);
    if (isUnits(units)) rules.max_units = units;
    else errors.units = 'Enter a whole number of at least 1';
  }
  const delivery = toNames(form.delivery);
  if (delivery.length > MAX_NAMES) errors.delivery = `Enter up to ${MAX_NAMES} names`;
  else if (delivery.length) rules.hidden_delivery = delivery;

  const payment = toNames(form.payment);
  if (payment.length > MAX_NAMES) errors.payment = `Enter up to ${MAX_NAMES} names`;
  else if (payment.length) rules.hidden_payment = payment;

  if (form.requireFloor) rules.require_floor = true;

  const valid = Object.keys(errors).length === 0;
  return {rules: valid ? rules : {}, errors, valid};
}

/**
 * Reads the stored rules. `valid` is false when the functions would ignore a part of them.
 * @param {string | null | undefined} json
 * @returns {{form: Form, valid: boolean}}
 */
export function parseStored(json) {
  const form = {units: '', delivery: '', payment: '', requireFloor: false};
  if (!json) return {form, valid: true};
  let stored;
  try {
    stored = JSON.parse(json);
  } catch {
    return {form, valid: false};
  }
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    return {form, valid: false};
  }
  let valid = true;
  if (stored.max_units !== undefined) {
    if (isUnits(stored.max_units)) form.units = String(stored.max_units);
    else valid = false;
  }
  if (typeof stored.require_floor === 'boolean') form.requireFloor = stored.require_floor;
  else if (stored.require_floor !== undefined) valid = false;
  for (const [field, names] of /** @type {const} */ ([
    ['delivery', stored.hidden_delivery],
    ['payment', stored.hidden_payment],
  ])) {
    if (names === undefined) continue;
    const isValid =
      Array.isArray(names) &&
      names.length <= MAX_NAMES &&
      names.every((name) => typeof name === 'string' && name.trim() !== '');
    if (isValid) form[field] = names.join('\n');
    else valid = false;
  }
  return {form, valid};
}
