// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {render} from 'preact';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

const texts = (extension, language) =>
  JSON.parse(readFileSync(`extensions/${extension}/locales/${language}.json`, 'utf8'));

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
const find = (selector) => document.querySelector(selector);
const text = () => document.body.textContent;

/** Shopify components are not registered here, so events carry the values that they would have. */
async function send(element, type, values = {}) {
  Object.assign(element, values);
  // Preact keeps the capital letter when the element does not know the event.
  for (const name of [type, type[0].toUpperCase() + type.slice(1)]) element.dispatchEvent(new Event(name));
  await settle();
}

afterEach(() => {
  render(null, document.body);
  vi.unstubAllGlobals();
});

test('both languages and both extensions have the same texts', () => {
  const keys = (value, path = '') =>
    typeof value === 'string' ? [path] : Object.entries(value).flatMap(([key, inner]) => keys(inner, `${path}.${key}`));
  // Polish has more plural forms.
  const comparable = (all) => keys(all).filter((key) => !/\.(few|many)$/.test(key)).sort();
  for (const extension of ['checkout-notice', 'order-notice']) {
    expect(comparable(texts(extension, 'pl'))).toEqual(comparable(texts(extension, 'en.default')));
  }
  for (const language of ['pl', 'en.default']) {
    expect(texts('order-notice', language).order).toEqual(texts('checkout-notice', language).order);
  }
});

describe('checkout', () => {
  /** The fake checkout: it keeps the metafields and can refuse changes. */
  let checkout;

  const LARGE = {id: 'line-1', quantity: 2, merchandise: {product: {id: 'gid://shopify/Product/1'}}};
  const SMALL = {id: 'line-2', quantity: 1, merchandise: {product: {id: 'gid://shopify/Product/2'}}};
  const group = (type, ...ids) => ({
    targetedCartLines: ids.map((id) => ({id})),
    selectedDeliveryOption: {handle: 'a'},
    deliveryOptions: [{handle: 'a', type}],
  });

  beforeEach(() => {
    const cart = new Map();
    const values = {rules: {require_floor: true}, lines: [LARGE, SMALL], groups: [group('shipping', 'line-1', 'line-2')]};
    checkout = {cart, values, refuse: () => false, changes: []};
    const metafield = (type, id, key, value) => ({target: {type, id}, metafield: {key, value}});
    vi.stubGlobal('shopify', {
      i18n: {
        translate: (key, options = {}) => {
          const found = key.split('.').reduce((all, part) => all[part], texts('checkout-notice', 'en.default'));
          return Object.entries(options).reduce(
            (result, [name, value]) => result.replace(`{{${name}}}`, value),
            typeof found === 'string' ? found : found.other,
          );
        },
      },
      appMetafields: {
        get value() {
          return [
            metafield('product', '1', 'bulky', 'true'),
            metafield('shop', '1', 'rules', JSON.stringify(values.rules)),
            ...[...cart].map(([key, value]) => metafield('cart', '1', key, value)),
          ];
        },
      },
      lines: {get value() { return values.lines; }},
      deliveryGroups: {get value() { return values.groups; }},
      instructions: {value: {metafields: {canSetCartMetafields: true, canDeleteCartMetafield: true}}},
      analytics: {publish: async () => {}},
      applyMetafieldChange: async (change) => {
        checkout.changes.push(change.key ?? change.metafield.key);
        if (checkout.refuse(change)) return {type: 'error', message: 'Refused'};
        if (change.type === 'removeCartMetafield') cart.delete(change.key);
        else cart.set(change.metafield.key, change.metafield.value);
        return {type: 'success'};
      },
    });
  });

  const saved = () => Object.fromEntries(checkout.cart);
  const open = async (name) => {
    const module =
      name === 'ThankYou'
        ? await import('../extensions/checkout-notice/src/ThankYou.jsx')
        : await import('../extensions/checkout-notice/src/Checkout.jsx');
    await module.default();
    await settle();
  };

  test('marks a required floor as missing until the buyer enters it', async () => {
    await open();
    expect(find('s-number-field').getAttribute('required')).not.toBeNull();
    expect(saved()).toEqual({floor_missing: 'true'});
    await send(find('s-number-field'), 'change', {value: '4'});
    expect(saved()).toEqual({floor: '4', lift: 'false'});
    await send(find('s-checkbox'), 'change', {checked: true});
    expect(saved()).toEqual({floor: '4', lift: 'true'});
  });

  test.each([[true, '', true], [false, '', false], [false, '999', true]])(
    'with a required floor: %s, the value "%s" shows an error: %s',
    async (required, value, hasError) => {
      checkout.values.rules = {require_floor: required};
      await open();
      await send(find('s-number-field'), 'change', {value});
      expect(find('s-number-field').hasAttribute('error')).toBe(hasError);
    },
  );

  test('the buyer can try again when the floor was not saved', async () => {
    await open();
    checkout.refuse = () => true;
    await send(find('s-number-field'), 'change', {value: '4'});
    expect(saved()).toEqual({floor_missing: 'true'});
    expect(text()).toContain('Your delivery details were not saved.');

    checkout.refuse = () => false;
    await send(find('s-banner s-button'), 'click');
    expect(saved()).toEqual({floor: '4', lift: 'false'});
    expect(find('s-banner')).toBeNull();
  });

  test('a quick second answer is not overwritten by the first one', async () => {
    await open();
    const field = find('s-number-field');
    await Promise.all([send(field, 'change', {value: '4'}), send(field, 'change', {value: '5'})]);
    expect(saved().floor).toBe('5');
  });

  test('asks nothing when the buyer collects the large item', async () => {
    checkout.values.groups = [group('pickup', 'line-1'), group('shipping', 'line-2')];
    checkout.cart.set('floor', '4');
    await open();
    expect(find('s-number-field')).toBeNull();
    expect(saved()).toEqual({});
  });

  test('offers the lift only with a floor, because it is saved only with it', async () => {
    checkout.values.rules = {};
    await open();
    expect(find('s-checkbox')).toBeNull();
    await send(find('s-number-field'), 'change', {value: '4'});
    expect(find('s-checkbox')).not.toBeNull();
  });

  test('has no empty list when no rule needs an explanation', async () => {
    await open();
    expect(find('s-unordered-list')).toBeNull();
    checkout.values.rules = {max_units: 3};
    await open();
    render(null, document.body);
    await open();
    expect(find('s-unordered-list').textContent).toContain('up to 3 large items');
  });

  test('shows nothing for small items', async () => {
    checkout.values.lines = [SMALL];
    await open();
    expect(text()).toBe('');
    expect(checkout.changes).toEqual([]);
  });

  describe('the Thank you page', () => {
    test('shows the answers', async () => {
      checkout.cart.set('floor', '4').set('lift', 'true');
      await open('ThankYou');
      expect(text()).toContain('Floor: 4');
      expect(text()).toContain('The building has a lift');
    });

    test('says what to do when the floor is unknown', async () => {
      await open('ThankYou');
      expect(text()).toContain('contact the store before the delivery');
    });

    test('says nothing to a buyer who collects the item', async () => {
      checkout.values.groups = [group('pickup', 'line-1', 'line-2')];
      await open('ThankYou');
      expect(text()).toBe('');
    });
  });
});

describe('settings', () => {
  /** The fake store: only what the page reads and writes. */
  let store;

  beforeEach(async () => {
    store = {rules: null, functions: [], refused: '', order: []};
    vi.stubGlobal('shopify', {});
    vi.stubGlobal('fetch', async (_, {body}) => {
      const {query, variables} = JSON.parse(body);
      const respond = (data) => ({ok: true, json: async () => ({data})});
      if (query.includes('query AppHome')) {
        const nodes = store.functions.map((handle) => ({id: handle, enabled: true, shopifyFunction: {appKey: 'ours', handle}}));
        return respond({
          shop: {id: 'shop', metafield: store.rules && {value: store.rules}},
          currentAppInstallation: {app: {apiKey: 'ours'}},
          validations: {nodes},
          deliveryCustomizations: {nodes: []},
          paymentCustomizations: {nodes: []},
          metafieldDefinitions: {nodes: []},
        });
      }
      const input = variables?.input;
      if (query.includes('metafieldDefinitionCreate')) store.order.push(variables.definition.key);
      if (query.includes('metafieldsSet')) {
        store.order.push('rules');
        store.rules = variables.metafields[0].value;
      }
      if (input?.functionHandle) {
        if (input.functionHandle === store.refused) return respond({payload: {userErrors: [{message: 'Limit reached'}]}});
        store.order.push(input.functionHandle);
        store.functions.push(input.functionHandle);
      }
      return respond({webPixel: null, payload: {userErrors: []}});
    });
    await (await import('../extensions/app-home/src/AppHome.jsx')).default();
    await settle();
  });

  const save = () => send(find('s-button[variant="primary"]'), 'click');

  test('creates the order fields before the rules, and the rules before the functions', async () => {
    await send(find('s-number-field'), 'input', {value: '3'});
    await send(find('s-checkbox'), 'change', {checked: true});
    await save();
    expect(store.order).toEqual(['floor', 'lift', 'rules', 'unit-limit', 'floor-check']);
    expect(JSON.parse(store.rules)).toEqual({max_units: 3, require_floor: true});
    expect(text()).toContain('Rules saved.');
  });

  test('names the function that failed and shows the real state of the others', async () => {
    store.refused = 'unit-limit';
    await send(find('s-number-field'), 'input', {value: '3'});
    await send(find('s-checkbox'), 'change', {checked: true});
    await save();
    expect(find('s-banner').textContent).toBe('"Limit of bulky products" was not turned on: Limit reached');
    const badges = Object.fromEntries(
      [...document.querySelectorAll('s-section')].map((section) => [
        section.getAttribute('heading') ?? section.heading,
        section.querySelector('s-badge')?.textContent,
      ]),
    );
    expect(badges).toMatchObject({'Unit limit': 'Not active', 'Delivery details': 'Active', Delivery: 'Off'});
  });

  test('saves nothing while a field is wrong', async () => {
    await send(find('s-number-field'), 'input', {value: '0'});
    await save();
    expect(store.order).toEqual([]);
    expect(text()).toContain('Correct the marked fields.');
  });
});
