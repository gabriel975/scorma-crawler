/**
 * Portrait / landscape phone lobby party UI must stay within viewport (no 470px overflow).
 */
import './stub-location.mjs';
import assert from 'assert';
import fs from 'fs';
import { readStashSource } from './stash-src.mjs';

const css = fs.readFileSync('src/ui/style.css', 'utf8');
const stash = readStashSource();

const joinBlock = stash.slice(stash.indexOf('lobby-join-row'), stash.indexOf('lobby-join-row') + 500);
assert.ok(!joinBlock.includes("width: '140px'"), 'join code input not fixed 140px wide');
assert.match(stash, /lobby-join-row/, 'join row markup present');

assert.match(css, /\.party-code\s*\{[^}]*flex-wrap:\s*wrap/s, 'party code row wraps');
assert.match(css, /\.party-code\s*\{[^}]*max-width:\s*100%/s, 'party code capped to panel width');
assert.match(css, /\.lobby-top-actions\s*\{[^}]*max-width:/s, 'lobby top actions width capped');
assert.match(css, /\.lobby-join-row[^}]*flex-wrap:\s*wrap/s, 'join row wraps on narrow screens');

assert.match(
  css,
  /@media \(max-width: 520px\)[\s\S]*\.lobby-root[\s\S]*overflow-x:\s*hidden/s,
  'portrait lobby clips horizontal spill',
);
assert.match(
  css,
  /#app\.hub-hideout-landscape-phone \.lobby-join-row[\s\S]*flex-direction:\s*column/s,
  'landscape join UI stacks vertically',
);
assert.match(
  css,
  /#app\.hub-hideout-landscape-phone \.open-rooms[\s\S]*max-width:\s*100%/s,
  'landscape open rooms panel fits column',
);

console.log('test-party-panel-bounds: ok');