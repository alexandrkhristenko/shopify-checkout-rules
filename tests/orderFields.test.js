import {afterEach, expect, test, vi} from 'vitest';
import {createOrderFields} from '../shared/orderFields.js';

const existing = (...keys) => ({metafieldDefinitions: {nodes: keys.map((key) => ({key}))}});

/** @param {(definition: any) => boolean} fails */
function recordFields(fails = () => false) {
  const created = [];
  vi.stubGlobal('fetch', async (_, {body}) => {
    const {definition} = JSON.parse(body).variables;
    created.push([definition.key, definition.type, definition.pin]);
    const userErrors = fails(definition) ? [{message: 'Refused'}] : [];
    return {ok: true, json: async () => ({data: {metafieldDefinitionCreate: {userErrors}}})};
  });
  return created;
}

afterEach(() => vi.unstubAllGlobals());

test('creates pinned fields that are missing', async () => {
  const created = recordFields();
  await createOrderFields(existing());
  expect(created).toEqual([
    ['floor', 'number_integer', true],
    ['lift', 'boolean', true],
  ]);
});

test('leaves existing fields as they are', async () => {
  const created = recordFields();
  await createOrderFields(existing('floor'));
  expect(created).toEqual([['lift', 'boolean', true]]);
});

test('creates a field without a pin when it cannot be pinned', async () => {
  const created = recordFields(({pin}) => pin);
  await createOrderFields(existing('lift'));
  expect(created).toEqual([
    ['floor', 'number_integer', true],
    ['floor', 'number_integer', false],
  ]);
});

test('reports a field that cannot be created', async () => {
  recordFields(() => true);
  await expect(createOrderFields(existing())).rejects.toThrow('Refused');
});
