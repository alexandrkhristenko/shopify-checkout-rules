/** Shopify understood the request and refused it. */
export class UserError extends Error {
  /** @param {{message: string, code?: string}[]} errors */
  constructor(errors) {
    super(errors.map(({message}) => message).join('. '));
    this.codes = errors.map(({code}) => code);
  }
}

/**
 * Runs an Admin API operation as the app, straight from the extension.
 * @param {string} query
 * @param {Record<string, unknown>} [variables]
 * @param {string} [ignoredCode] Code of an error that is an expected answer
 */
export async function adminRequest(query, variables, ignoredCode) {
  const response = await fetch('shopify:admin/api/2026-10/graphql.json', {
    method: 'POST',
    body: JSON.stringify({query, variables}),
  });
  if (!response.ok) throw new Error(`Shopify returned status ${response.status}`);
  const {data, errors: allErrors} = await response.json();
  const errors = allErrors?.filter(
    (/** @type {any} */ e) => !ignoredCode || e.extensions?.code !== ignoredCode,
  );
  if (errors?.length) throw new Error(errors.map((/** @type {any} */ e) => e.message).join('. '));
  for (const payload of Object.values(data)) {
    const userErrors = /** @type {any} */ (payload)?.userErrors;
    if (userErrors?.length) {
      throw new UserError(userErrors);
    }
  }
  return data;
}

/**
 * @param {string} ownerId
 * @param {string} key
 * @param {string} type
 * @param {string} value
 */
export function saveMetafield(ownerId, key, type, value) {
  return adminRequest(
    `mutation SaveMetafield($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) { userErrors { message } }
    }`,
    {metafields: [{ownerId, namespace: '$app', key, type, value}]},
  );
}

/** @param {unknown} error */
export const messageOf = (error) => (error instanceof Error ? error.message : String(error));
