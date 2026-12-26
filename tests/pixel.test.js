import {afterEach, expect, test, vi} from 'vitest';
import {applyPixel, isEndpoint, loadPixel} from '../shared/pixel.js';

const answer = (body) => vi.stubGlobal('fetch', async () => ({ok: true, json: async () => body}));

afterEach(() => vi.unstubAllGlobals());

test('isEndpoint accepts only https addresses', () => {
  expect(isEndpoint('https://example.com/events?a=1')).toBe(true);
  for (const text of ['http://example.com', 'example.com', 'https://', 'javascript:alert(1)', 'https://a:b@example.com']) {
    expect(isEndpoint(text)).toBe(false);
  }
});

test('loadPixel reads the settings, and a missing pixel is not an error', async () => {
  answer({data: {webPixel: {id: '1', settings: '{"endpoint":"https://a.example"}'}}});
  expect(await loadPixel()).toEqual({id: '1', endpoint: 'https://a.example'});
  answer({data: {webPixel: null}, errors: [{message: 'None', extensions: {code: 'RESOURCE_NOT_FOUND'}}]});
  expect(await loadPixel()).toBe(null);
  answer({data: null, errors: [{message: 'Denied', extensions: {code: 'ACCESS_DENIED'}}]});
  await expect(loadPixel()).rejects.toThrow('Denied');
});

test('applyPixel sends only the change that is needed', async () => {
  const requests = [];
  vi.stubGlobal('fetch', async (_, {body}) => {
    const {query, variables} = JSON.parse(body);
    requests.push([query.match(/webPixel(Create|Update|Delete)/)[1], variables]);
    return {ok: true, json: async () => ({data: {}})};
  });
  const pixel = {id: '1', endpoint: 'https://a.example'};
  const webPixel = {settings: '{"endpoint":"https://b.example"}'};
  await applyPixel(null, '');
  await applyPixel(pixel, 'https://a.example');
  await applyPixel(null, 'https://b.example');
  await applyPixel(pixel, 'https://b.example');
  await applyPixel(pixel, '');
  expect(requests).toEqual([
    ['Create', {webPixel}],
    ['Update', {id: '1', webPixel}],
    ['Delete', {id: '1'}],
  ]);
});
