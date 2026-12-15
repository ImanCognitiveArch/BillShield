import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGif} from './docs/discussion.mjs';

test('legacy preset keys and supported relative paths resolve to bundled GIFs', () => {
  for (const input of ['celebrate','./gifs/celebrate.gif','gifs/celebrate.gif','reactions/celebrate.gif']) {
    assert.equal(normalizeGif(input),'reactions/celebrate.gif');
  }
});

test('accepts a direct HTTPS GIF URL and excludes unsupported paths or schemes', () => {
  const external = 'https://media.example.com/reaction.GIF?size=large';
  assert.equal(normalizeGif(external),external);
  for (const invalid of [null,'//media.example.com/test.gif','http://example.com/test.gif','../reactions/celebrate.gif','gifs/unknown.gif','https://example.com/test.html']) {
    assert.equal(normalizeGif(invalid),null);
  }
});
