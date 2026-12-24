// tests for the small pages that only send people on: /start and /link/alexa
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const page = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function goes(p, search = '', hash = '') {
  const out = [];
  const js = [...page(p).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  vm.runInNewContext(js, { location: { search, hash, replace: (u) => out.push(u) } });
  assert.equal(out.length, 1, 'goes on once');
  return out[0];
}

test('/start goes to the guide and keeps the query', () => {
  const at = '/guide/getting-started/';
  assert.equal(goes('start/index.html'), at);
  assert.equal(goes('start/index.html', '?app=1'), `${at}?app=1#set-up-with-the-app`);
  assert.equal(goes('start/index.html', '?m=MB1D'), `${at}?m=MB1D`);
  assert.equal(goes('start/index.html', '?u=5KASX'), `${at}?u=5KASX`);
  assert.equal(goes('start/index.html', '?u=//evil.example'), `${at}?u=//evil.example`);
});

test('/start with a board code still opens that board', () => {
  for (const s of ['?m=MB1D&u=5KAS', '?u=5kas&m=MB1W', '?u=5KAS']) assert.equal(goes('start/index.html', s), '/hi/5KAS', s);
});

test('/start works with no JavaScript and its place in the guide is there', () => {
  assert.match(page('start/index.html'), /<noscript><meta http-equiv="refresh" content="0;url=\/guide\/getting-started\/"><\/noscript>/);
  assert.match(page('start/index.html'), /<a class="back" href="\/guide\/getting-started\/">/);
  assert.match(page('guide/getting-started/index.html'), /id="set-up-with-the-app"/);
});

test('/link/alexa hands the answer to the web app unchanged', () => {
  const at = 'https://web.mooboard.co/link/alexa';
  assert.equal(goes('link/alexa/index.html', '?code=a%2Bb&state=x%3D'), `${at}?code=a%2Bb&state=x%3D`);
  assert.equal(goes('link/alexa/index.html', '?error=access_denied&state=x'), `${at}?error=access_denied&state=x`);
  assert.match(page('link/alexa/index.html'), /name="referrer" content="no-referrer"/);
});
