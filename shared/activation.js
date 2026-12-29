import {adminRequest, messageOf} from './admin.js';

/** @typedef {'unit-limit' | 'delivery-rule' | 'payment-rule' | 'floor-check'} Handle */
/** @typedef {{id: string, enabled: boolean}} Activation */
/** @typedef {Partial<Record<Handle, Activation>>} Activations */

export const ACTIVATION_FIELDS = `
  validations(first: 25) { nodes { id enabled shopifyFunction { appKey handle } } }
  deliveryCustomizations(first: 25) { nodes { id enabled shopifyFunction { appKey handle } } }
  paymentCustomizations(first: 25) { nodes { id enabled shopifyFunction { appKey handle } } }
  currentAppInstallation { app { apiKey } }
`;

/**
 * The app's own activations. Other apps can have functions of the same types.
 * @param {any} data
 * @returns {Activations}
 */
export function activationsOf(data) {
  const {apiKey} = data.currentAppInstallation.app;
  /** @type {any[]} */
  const nodes = [
    ...data.validations.nodes,
    ...data.deliveryCustomizations.nodes,
    ...data.paymentCustomizations.nodes,
  ];
  return Object.fromEntries(
    nodes
      .filter(({shopifyFunction}) => shopifyFunction?.appKey === apiKey)
      .map(({id, enabled, shopifyFunction}) => [shopifyFunction.handle, {id, enabled}]),
  );
}

const VALIDATION = {
  create: `mutation Create($input: ValidationCreateInput!) {
    validationCreate(validation: $input) { userErrors { message } }
  }`,
  update: `mutation Update($id: ID!, $input: ValidationUpdateInput!) {
    validationUpdate(id: $id, validation: $input) { userErrors { message } }
  }`,
  input: (/** @type {boolean} */ enabled) => ({enable: enabled}),
};

/** @type {Record<Handle, {create: string, update: string, input: (enabled: boolean) => object, title: string}>} */
const FUNCTIONS = {
  'unit-limit': {title: 'Limit of bulky products', ...VALIDATION},
  'floor-check': {title: 'Floor for bulky products', ...VALIDATION},
  'delivery-rule': {
    title: 'Delivery of bulky products',
    create: `mutation Create($input: DeliveryCustomizationInput!) {
      deliveryCustomizationCreate(deliveryCustomization: $input) { userErrors { message } }
    }`,
    update: `mutation Update($id: ID!, $input: DeliveryCustomizationInput!) {
      deliveryCustomizationUpdate(id: $id, deliveryCustomization: $input) { userErrors { message } }
    }`,
    input: (enabled) => ({enabled}),
  },
  'payment-rule': {
    title: 'Payment for bulky products',
    create: `mutation Create($input: PaymentCustomizationInput!) {
      paymentCustomizationCreate(paymentCustomization: $input) { userErrors { message } }
    }`,
    update: `mutation Update($id: ID!, $input: PaymentCustomizationInput!) {
      paymentCustomizationUpdate(id: $id, paymentCustomization: $input) { userErrors { message } }
    }`,
    input: (enabled) => ({enabled}),
  },
};

/**
 * Turns the functions on or off, and changes only those that differ. One that fails does not stop
 * the others, and the error names it.
 * @param {Activations} current
 * @param {Record<Handle, boolean>} wanted
 */
export async function applyActivations(current, wanted) {
  /** @type {string[]} */
  const failed = [];
  for (const [key, enabled] of Object.entries(wanted)) {
    const handle = /** @type {Handle} */ (key);
    const {create, update, input, title} = FUNCTIONS[handle];
    const existing = current[handle];
    try {
      if (existing && existing.enabled !== enabled) {
        await adminRequest(update, {id: existing.id, input: input(enabled)});
      } else if (!existing && enabled) {
        await adminRequest(create, {input: {...input(true), functionHandle: handle, title}});
      }
    } catch (error) {
      failed.push(`"${title}" was not turned ${enabled ? 'on' : 'off'}: ${messageOf(error)}`);
    }
  }
  if (failed.length) throw new Error(failed.join('. '));
}
