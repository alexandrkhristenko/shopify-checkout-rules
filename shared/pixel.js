import {adminRequest} from './admin.js';

/** @typedef {{id: string, endpoint: string}} Pixel */

/** @returns {Promise<Pixel | null>} */
export async function loadPixel() {
  // Shopify answers with this error until the app creates its pixel.
  const {webPixel} = await adminRequest('query { webPixel { id settings } }', {}, 'RESOURCE_NOT_FOUND');
  if (!webPixel) return null;
  const {id, settings} = webPixel;
  const {endpoint = ''} = typeof settings === 'string' ? JSON.parse(settings) : settings;
  return {id, endpoint};
}

/** @param {string} text */
export function isEndpoint(text) {
  try {
    const {protocol, username, password} = new URL(text);
    return protocol === 'https:' && !username && !password;
  } catch {
    return false;
  }
}

/**
 * Creates, changes or deletes the pixel. Without an address there is no pixel.
 * @param {Pixel | null} current
 * @param {string} endpoint
 */
export async function applyPixel(current, endpoint) {
  if (endpoint === (current?.endpoint ?? '')) return;
  const webPixel = {settings: JSON.stringify({endpoint})};
  if (!endpoint) {
    await adminRequest(
      'mutation Delete($id: ID!) { webPixelDelete(id: $id) { userErrors { message } } }',
      {id: current?.id},
    );
  } else if (current) {
    await adminRequest(
      `mutation Update($id: ID!, $webPixel: WebPixelInput!) {
        webPixelUpdate(id: $id, webPixel: $webPixel) { userErrors { message } }
      }`,
      {id: current.id, webPixel},
    );
  } else {
    await adminRequest(
      `mutation Create($webPixel: WebPixelInput!) {
        webPixelCreate(webPixel: $webPixel) { userErrors { message } }
      }`,
      {webPixel},
    );
  }
}
