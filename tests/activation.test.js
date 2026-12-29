import {afterEach, expect, test, vi} from 'vitest';
import {activationsOf, applyActivations} from '../shared/activation.js';

const node = (id, handle, appKey = 'ours', enabled = true) => ({
  id,
  enabled,
  shopifyFunction: {appKey, handle},
});

function recordRequests() {
  const requests = [];
  vi.stubGlobal('fetch', async (_, {body}) => {
    const {query, variables} = JSON.parse(body);
    requests.push([query.match(/\b(\w+(?:Create|Update))\(/)[1], variables]);
    return {ok: true, json: async () => ({data: {}})};
  });
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

test('finds only the functions of this app', () => {
  const data = {
    currentAppInstallation: {app: {apiKey: 'ours'}},
    validations: {nodes: [node('1', 'unit-limit', 'theirs'), node('2', 'unit-limit')]},
    deliveryCustomizations: {nodes: [node('3', 'delivery-rule', 'ours', false)]},
    paymentCustomizations: {nodes: []},
  };
  expect(activationsOf(data)).toEqual({
    'unit-limit': {id: '2', enabled: true},
    'delivery-rule': {id: '3', enabled: false},
  });
});

test('creates, turns on, and turns off only what differs', async () => {
  const requests = recordRequests();
  await applyActivations(
    {'delivery-rule': {id: '3', enabled: false}, 'payment-rule': {id: '4', enabled: true}},
    {'unit-limit': true, 'delivery-rule': true, 'payment-rule': false},
  );
  expect(requests).toEqual([
    ['validationCreate', {input: {enable: true, functionHandle: 'unit-limit', title: 'Limit of bulky products'}}],
    ['deliveryCustomizationUpdate', {id: '3', input: {enabled: true}}],
    ['paymentCustomizationUpdate', {id: '4', input: {enabled: false}}],
  ]);
});

test('one function that fails does not stop the others', async () => {
  const requests = [];
  vi.stubGlobal('fetch', async (_, {body}) => {
    const {query} = JSON.parse(body);
    requests.push(query.match(/\b(\w+Create)\(/)[1]);
    const userErrors = query.includes('validationCreate') ? [{message: 'Limit reached'}] : [];
    return {ok: true, json: async () => ({data: {payload: {userErrors}}})};
  });
  await expect(applyActivations({}, {'unit-limit': true, 'delivery-rule': true, 'payment-rule': true})).rejects.toThrow(
    '"Limit of bulky products" was not turned on: Limit reached',
  );
  expect(requests).toEqual(['validationCreate', 'deliveryCustomizationCreate', 'paymentCustomizationCreate']);
});

test('does nothing when the state is already right', async () => {
  const requests = recordRequests();
  await applyActivations(
    {'unit-limit': {id: '1', enabled: true}},
    {'unit-limit': true, 'delivery-rule': false, 'payment-rule': false},
  );
  expect(requests).toEqual([]);
});
