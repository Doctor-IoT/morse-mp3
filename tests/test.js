// Run with: node tests/test.js   (no dependencies; uses the bundled lame.min.js)
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const assets = path.join(__dirname, '..', 'morse-mp3', 'assets');
const ctx = { setTimeout, Promise, Int8Array, Int16Array };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(assets, 'lame.min.js'), 'utf8'), ctx);
const M = require(path.join(assets, 'morse-mp3.js'));
const str = (t, m) => M.morseToString(M.textToMorse(t, m));

// Morse table
assert.strictEqual(str('SOS', 'all'), '... --- ...');
assert.strictEqual(str('CQ DX', 'all'), '-.-. --.- / -.. -..-');
// Character filters
assert.strictEqual(str('A, 5!', 'alnum'), '.- / .....');
assert.strictEqual(str('A, 5!', 'punct'), '.- --..-- / ..... -.-.--');
assert.strictEqual(str('è', 'all'), '.-..-');   // accented letters have their own code (È)
assert.strictEqual(str('é', 'all'), '..-..');   // (É)
assert.strictEqual(str('è', 'alnum'), '.');     // accents stripped
assert.strictEqual(str('###', 'all'), '');      // unsupported characters are skipped
// Timing: PARIS at 20 WPM = 43 units of 60 ms + 0.15 s tail
const w = M.textToMorse('PARIS', 'all');
assert(Math.abs(M.estimateSeconds(w, 20) - (43 * 0.06 + 0.15)) < 1e-9);
const src = M.createSource(w, 20, 800, 16000);
assert(Math.abs(src.seconds - M.estimateSeconds(w, 20)) < 1e-3);
// UI strings: same keys in every language
assert.deepStrictEqual(Object.keys(M.I18N.en).sort(), Object.keys(M.I18N.it).sort());
// MP3 encoding
M.encodeSource(src, 16000, ctx.lamejs).then(parts => {
  const buf = Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length)));
  assert(buf.length > 500);
  assert(buf[0] === 0xff || buf.slice(0, 3).toString() === 'ID3'); // MP3 frame sync or ID3 tag
  console.log('All tests passed (mp3 bytes: ' + buf.length + ')');
});
