import {readFileSync, readdirSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {MAX_NAMES, parseStored, validateForm} from '../shared/rules.js';

const form = (change = {}) => ({units: '', delivery: '', payment: '', requireFloor: false, ...change});
const lines = (count) => Array.from({length: count}, (_, index) => `Method ${index}`).join('\n');

describe('validateForm', () => {
  test('leaves out the rules with empty fields', () => {
    expect(validateForm(form({units: ' ', delivery: '\n \n'}))).toEqual({
      rules: {},
      errors: {},
      valid: true,
    });
  });

  test('returns all rules', () => {
    const {rules} = validateForm(form({units: '3', delivery: 'Pickup\nExpress', payment: 'Cash', requireFloor: true}));
    expect(rules).toEqual({
      max_units: 3,
      hidden_delivery: ['Pickup', 'Express'],
      hidden_payment: ['Cash'],
      require_floor: true,
    });
  });

  test('trims names and removes repeated ones', () => {
    expect(validateForm(form({delivery: ' Pickup \r\n\nPICKUP\nExpress'})).rules.hidden_delivery).toEqual([
      'Pickup',
      'Express',
    ]);
  });

  test.each(['0', '-1', '2.5', 'abc', '2147483648'])('rejects the limit "%s"', (units) => {
    const result = validateForm(form({units, payment: 'Cash'}));
    expect(result.valid).toBe(false);
    expect(result.rules).toEqual({});
    expect(Object.keys(result.errors)).toEqual(['units']);
  });

  test.each(['delivery', 'payment'])('limits the number of %s names', (field) => {
    expect(validateForm(form({[field]: lines(MAX_NAMES)})).valid).toBe(true);
    expect(validateForm(form({[field]: lines(MAX_NAMES + 1)})).errors[field]).toBeTruthy();
  });
});

describe('parseStored', () => {
  test('reads back what the form saved', () => {
    const typed = form({units: '3', delivery: 'Pickup\nExpress', payment: 'Cash', requireFloor: true});
    const {rules} = validateForm(typed);
    expect(parseStored(JSON.stringify(rules))).toEqual({form: typed, valid: true});
  });

  test('treats missing rules as an empty valid form', () => {
    expect(parseStored(null)).toEqual({form: form(), valid: true});
    expect(parseStored('{}')).toEqual({form: form(), valid: true});
  });

  test('keeps the valid part of the rules', () => {
    expect(parseStored('{"max_units":0,"hidden_payment":["Cash"]}')).toEqual({
      form: form({payment: 'Cash'}),
      valid: false,
    });
  });

  test.each(['{', 'null', '[]', '1'])('does not throw on %s', (json) => {
    expect(parseStored(json)).toEqual({form: form(), valid: false});
  });

  test('agrees with the functions on invalid settings', () => {
    const invalid = ['unit-limit', 'delivery-rule', 'payment-rule', 'floor-check'].flatMap((name) => {
      const folder = new URL(`../extensions/${name}/tests/fixtures/`, import.meta.url);
      return readdirSync(folder)
        .filter((file) => /^(invalid|empty-name|too-many|settings-are-not)/.test(file))
        .map((file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')));
    });
    expect(invalid.length).toBeGreaterThan(8);
    for (const {payload} of invalid) {
      expect(parseStored(JSON.stringify(payload.input.shop.metafield.jsonValue)).valid).toBe(false);
    }
  });
});
