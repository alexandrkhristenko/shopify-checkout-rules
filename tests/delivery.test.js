import {describe, expect, test} from 'vitest';
import {
  activeRules,
  answersToSave,
  bulkyLines,
  changesBetween,
  isCollected,
  isLoaded,
  parseFloor,
  readSaved,
  syncAction,
  unitsOf,
} from '../shared/delivery.js';

const bulky = (id, value = 'true') => ({target: {type: 'product', id}, metafield: {key: 'bulky', value}});
const rules = (value) => [{target: {type: 'shop', id: '1'}, metafield: {key: 'rules', value}}];
const line = (id, quantity) => ({id: `line-${id}`, quantity, merchandise: {product: {id: `gid://shopify/Product/${id}`}}});

const bulkyUnits = (lines, metafields) => unitsOf(bulkyLines(lines, metafields));

describe('the units of bulky products', () => {
  test('adds up only bulky products, with both kinds of id', () => {
    const metafields = [bulky('1'), bulky('gid://shopify/Product/2', true), bulky('3', 'false')];
    expect(bulkyUnits([line(1, 2), line(2, 3), line(3, 10), line(4, 10)], metafields)).toBe(5);
  });

  test('is zero without bulky products', () => {
    expect(bulkyUnits([], [bulky('1')])).toBe(0);
    expect(bulkyUnits([line(1, 2), {quantity: 1, merchandise: {}}], [])).toBe(0);
    expect(bulkyUnits([line(1, 2)], rules('true'))).toBe(0);
  });
});

describe('activeRules', () => {
  test('names the rules that have settings', () => {
    expect(activeRules(rules('{"max_units":3,"hidden_payment":["Cash"]}'))).toEqual({
      maxUnits: 3,
      delivery: false,
      payment: true,
      requireFloor: false,
    });
  });

  test.each([[[]], [rules('{')], [rules('{"max_units":0,"hidden_delivery":[]}')]])(
    'has no rules for %j',
    (metafields) => {
      expect(activeRules(metafields)).toEqual({maxUnits: null, delivery: false, payment: false, requireFloor: false});
    },
  );
});

describe('isCollected', () => {
  const group = (type, ...lines) => ({
    targetedCartLines: lines.map((id) => ({id: `line-${id}`})),
    selectedDeliveryOption: {handle: 'a'},
    deliveryOptions: [{handle: 'a', type}, {handle: 'b', type: 'shipping'}],
  });
  const large = [line(1, 1), line(2, 1)];

  test('needs pickup for every bulky item', () => {
    expect(isCollected([group('pickup', 1), group('pickupPoint', 2)], large)).toBe(true);
    expect(isCollected([group('pickup', 1), group('shipping', 2)], large)).toBe(false);
    expect(isCollected([group('local', 1, 2)], large)).toBe(false);
  });

  test('does not look at the small items', () => {
    expect(isCollected([group('pickup', 1, 2), group('shipping', 3)], large)).toBe(true);
    expect(isCollected([group('shipping', 1, 2), group('pickup', 3)], large)).toBe(false);
  });

  test('is false before the buyer has delivery options', () => {
    expect(isCollected([], large)).toBe(false);
    expect(isCollected([{targetedCartLines: [{id: 'line-1'}], deliveryOptions: []}], large)).toBe(false);
  });
});

test.each([['0', 0], ['12', 12], ['-1', -1], [' 3 ', 3], ['', null], [' ', null], ['2.5', null], ['201', null], ['-6', null], ['abc', null]])(
  'parseFloor("%s") is %s',
  (text, floor) => expect(parseFloor(text)).toBe(floor),
);

test('readSaved reads the answers of one owner', () => {
  const entry = (type, key, value) => ({target: {type, id: '1'}, metafield: {key, value}});
  const metafields = [
    entry('cart', 'floor', 0),
    entry('cart', 'lift', true),
    entry('order', 'floor', '7'),
    entry('shop', 'rules', '{}'),
  ];
  expect(readSaved(metafields, 'cart')).toEqual({floor: '0', lift: 'true'});
  expect(readSaved(metafields, 'order')).toEqual({floor: '7'});
  expect(readSaved([], 'cart')).toEqual({});
});

test('answersToSave marks a missing floor only when it is required', () => {
  expect(answersToSave(' 4 ', true, true)).toEqual({floor: '4', lift: 'true'});
  expect(answersToSave('0', false, false)).toEqual({floor: '0', lift: 'false'});
  expect(answersToSave('999', true, true)).toEqual({floor_missing: 'true'});
  expect(answersToSave('', true, false)).toEqual({});
});

describe('changesBetween', () => {
  const summary = (saved, wanted) =>
    changesBetween(saved, wanted).map((change) => [change.type, change.key ?? change.metafield.key]);

  test('replaces the mark with the answers', () => {
    expect(summary({floor_missing: 'true'}, {floor: '4', lift: 'true'})).toEqual([
      ['updateCartMetafield', 'floor'],
      ['updateCartMetafield', 'lift'],
      ['removeCartMetafield', 'floor_missing'],
    ]);
  });

  test('changes only what differs, and never removes what is not there', () => {
    expect(summary({floor: '4', lift: 'true'}, {floor: '4', lift: 'false'})).toEqual([
      ['updateCartMetafield', 'lift'],
    ]);
    expect(summary({}, {floor_missing: 'true'})).toEqual([['updateCartMetafield', 'floor_missing']]);
    expect(summary({}, {})).toEqual([]);
  });
});

test('isLoaded waits for the shop metafield, because cart metafields arrive first', () => {
  const entry = (type, key) => ({target: {type, id: '1'}, metafield: {key, value: '1'}});
  expect(isLoaded([])).toBe(false);
  expect(isLoaded([entry('cart', 'floor'), entry('cart', 'lift')])).toBe(false);
  expect(isLoaded([entry('cart', 'floor'), entry('shop', 'rules')])).toBe(true);
});

describe('syncAction', () => {
  const state = (change) => ({
    isLoaded: true,
    needsFloor: true,
    asksFloor: true,
    requireFloor: true,
    hasSaved: false,
    hasTypedFloor: false,
    ...change,
  });

  test('does not touch saved answers before the products are known', () => {
    expect(syncAction(state({isLoaded: false, needsFloor: false, asksFloor: false, hasSaved: true}))).toBe('none');
  });

  test('marks a missing required floor, and restores a typed one', () => {
    expect(syncAction(state())).toBe('save');
    expect(syncAction(state({requireFloor: false, hasTypedFloor: true}))).toBe('save');
    expect(syncAction(state({requireFloor: false}))).toBe('none');
    expect(syncAction(state({hasSaved: true}))).toBe('none');
    expect(syncAction(state({asksFloor: false}))).toBe('none');
  });

  test('clears answers that the order no longer needs', () => {
    expect(syncAction(state({needsFloor: false, asksFloor: false, hasSaved: true}))).toBe('clear');
    expect(syncAction(state({needsFloor: false, asksFloor: false}))).toBe('none');
  });
});
