import {UserError, adminRequest} from './admin.js';
import {ANSWER_TYPES} from './delivery.js';

const FIELDS = [
  {key: 'floor', name: 'Delivery floor', type: ANSWER_TYPES.floor},
  {key: 'lift', name: 'Building has a lift', type: ANSWER_TYPES.lift},
];

export const ORDER_FIELDS = `
  metafieldDefinitions(ownerType: ORDER, namespace: "$app", first: 10) { nodes { key } }
`;

/** @param {typeof FIELDS[number] & {pin: boolean}} field */
const createField = (field) =>
  adminRequest(
    `mutation CreateField($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) { userErrors { message code } }
    }`,
    {
      definition: {
        ...field,
        namespace: '$app',
        ownerType: 'ORDER',
        access: {admin: 'MERCHANT_READ'},
        // Shopify copies the cart metafield with the same key to each new order.
        capabilities: {cartToOrderCopyable: {enabled: true}},
      },
    },
  );

/**
 * Creates the order metafields for the floor and the lift. They are not in the app configuration,
 * because Shopify cannot pin those, and the order page shows only pinned metafields.
 * @param {{metafieldDefinitions: {nodes: {key: string}[]}}} data
 */
export async function createOrderFields({metafieldDefinitions}) {
  const existing = new Set(metafieldDefinitions.nodes.map(({key}) => key));
  for (const field of FIELDS) {
    if (existing.has(field.key)) continue;
    try {
      await createField({...field, pin: true});
    } catch (error) {
      // A store can have only a limited number of pinned metafields. The field matters more.
      const isPinRefused = error instanceof UserError && error.codes.includes('PINNED_LIMIT_REACHED');
      if (!isPinRefused) throw error;
      await createField({...field, pin: false});
    }
  }
}
