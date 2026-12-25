import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLOURS } from '../src/map/colours.js';

const folder = new URL('../src/styles/', import.meta.url);
const read = (name) => readFile(new URL(name, folder), 'utf8');
const tokens = Object.fromEntries([...(await read('tokens.css')).matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, colour]) => [name, colour]));

// How far apart two colours are in brightness, from 1 to 21, as the accessibility rules measure it.
function contrast(a, b) {
  const brightness = (colour) => {
    const [red, green, blue] = [1, 3, 5]
      .map((start) => parseInt(colour.slice(start, start + 2), 16) / 255)
      .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, light] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

test('every colour, letter size and corner is written down once, in tokens.css', async () => {
  for (const name of (await readdir(folder)).filter((file) => file !== 'tokens.css')) {
    const style = await read(name);
    assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgba?\(/i, name);
    assert.doesNotMatch(style, /font(-size)?: (?!inherit;|var\(--text-)/, name);
    assert.doesNotMatch(style, /border-radius: (?!var\(--corner|0;)/, name);
  }
});

test('the page uses the same colours as the map', () => {
  for (const [name, token] of Object.entries({ moving: 'moving', still: 'still', outOfDate: 'out-of-date', path: 'path', selected: 'selected', ink: 'ink' })) {
    assert.equal(tokens[token], COLOURS[name], name);
  }
});

test('all text can be read on every surface, and every sign can be seen', () => {
  const surfaces = ['page', 'surface', 'raised', 'hover'];
  const check = (names, on, least) => {
    for (const name of names) for (const surface of on) {
      const found = contrast(tokens[name], tokens[surface]);
      assert.ok(found >= least, `${name} on ${surface}: ${found.toFixed(2)}`);
    }
  };
  check(['ink', 'soft-ink', 'link', 'error'], surfaces, 4.5);
  check(['on-accent'], ['accent', 'accent-hover'], 4.5);
  check(['ink'], ['warning-paper', 'error-paper'], 4.5);
  check(['moving', 'still', 'out-of-date', 'not-shown', 'path', 'selected'], [...surfaces, 'water'], 3);
  check(['edge'], ['page', 'surface'], 3);
});
