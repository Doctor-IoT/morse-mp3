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

// --- HF noise ---
const SR = 16000, rms = (a, i0, i1) => { let x = 0; for (let i = i0; i < i1; i++) { x += a[i] * a[i]; } return Math.sqrt(x / (i1 - i0)); };
const readAll = (src) => { const parts = []; let c; while ((c = src.read(4096))) { parts.push(c); } const o = new Int16Array(src.total); let p = 0; parts.forEach(x => { o.set(x, p); p += x.length; }); return o; };
// duration with noise = estimate (0.5 s noise lead-in, 1 s tail)
const tw = M.textToMorse('TTTT', 'all');
const nsrc = M.createSource(tw, 10, 800, SR, { noise: 'white', snr: 10, seed: 1 });
assert(Math.abs(nsrc.seconds - M.estimateSeconds(tw, 10, true)) < 1e-3);
assert(M.estimateSeconds(tw, 10, true) > M.estimateSeconds(tw, 10, false) + 1.3);
// measured SNR matches the requested one (white noise): lead-in = noise only, middle of first dash = tone + noise
for (const want of [15, 5, -5]) {
  const pcm = readAll(M.createSource(tw, 10, 800, SR, { noise: 'white', snr: want, seed: 7 }));
  const n = rms(pcm, 0, 0.5 * SR);
  const dashStart = 0.5 * SR, dashLen = 0.36 * SR;          // first T at 10 WPM: 3 x 0.12 s
  const tot = rms(pcm, dashStart + 0.08 * SR, dashStart + dashLen - 0.08 * SR);
  const got = 10 * Math.log10(Math.max(tot * tot - n * n, 1e-9) / (n * n));
  assert(Math.abs(got - want) < 2, 'SNR want ' + want + ' got ' + got.toFixed(1));
}
// static + QSB: finite, inside 16-bit range, reproducible with the same seed, different with another
const o = { noise: 'static', snr: 0, qsb: true };
const a1 = readAll(M.createSource(tw, 15, 700, SR, Object.assign({ seed: 3 }, o)));
const a2 = readAll(M.createSource(tw, 15, 700, SR, Object.assign({ seed: 3 }, o)));
const a3 = readAll(M.createSource(tw, 15, 700, SR, Object.assign({ seed: 4 }, o)));
assert(a1.every((v, i) => v === a2[i]) && !a1.every((v, i) => v === a3[i]));
assert(a1.some(v => Math.abs(v) > 100));
// noise 'none' leaves the clean path untouched (0.8 full-scale tone)
const clean = readAll(M.createSource(tw, 10, 800, SR, { noise: 'none' }));
assert(Math.max.apply(null, Array.from(clean.slice(0, 20000))) > 0.79 * 32767);

// --- Receiver filter: where the noise power sits (noise-only lead-in, 0.5 s) ---
const powerIn = (a, n, f0, f1) => { // power between f0 and f1 Hz via Goertzel, relative to the total 0..SR/2
  let band = 0, all = 0;
  for (let f = 25; f < SR / 2; f += 50) {
    const w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const s0 = a[i] + c * s1 - s2; s2 = s1; s1 = s0; }
    const p = s1 * s1 + s2 * s2 - c * s1 * s2; all += p; if (f >= f0 && f < f1) { band += p; }
  }
  return band / all;
};
const lead = (filter) => readAll(M.createSource(tw, 10, 800, SR, { noise: 'white', filter, snr: 0, seed: 9 }));
const nWide = lead('wide'), nNarrow = lead('narrow'), nNone = lead('none');
assert(powerIn(nNarrow, 8000, 550, 1050) > 0.7, 'narrow filter keeps noise around the pitch');
assert(powerIn(nWide, 8000, 550, 1050) < 0.35, 'wide filter is wider than the narrow one');
assert(powerIn(nWide, 8000, 300, 2700) > 0.8, 'wide filter: noise within 300-2700 Hz');
assert(powerIn(nNone, 8000, 4000, 8000) > 0.4, 'no filter: noise reaches the upper half of the band');
// the requested SNR holds for every filter
for (const filter of ['wide', 'narrow', 'none']) {
  const pcm = readAll(M.createSource(tw, 10, 800, SR, { noise: 'white', filter, snr: 6, seed: 5 }));
  const n = rms(pcm, 0, 0.5 * SR), tot = rms(pcm, 0.58 * SR, 0.78 * SR);
  const got = 10 * Math.log10(Math.max(tot * tot - n * n, 1e-9) / (n * n));
  assert(Math.abs(got - 6) < 2.5, filter + ' filter SNR ' + got.toFixed(1));
}

// UI strings: same keys in every language
assert.deepStrictEqual(Object.keys(M.I18N.en).sort(), Object.keys(M.I18N.it).sort());
// MP3 encoding
M.encodeSource(src, 16000, ctx.lamejs, null, 64).then(parts => {
  const buf = Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length)));
  assert(buf.length > 500);
  assert(buf[0] === 0xff || buf.slice(0, 3).toString() === 'ID3'); // MP3 frame sync or ID3 tag
  console.log('All tests passed (mp3 bytes: ' + buf.length + ')');
});
