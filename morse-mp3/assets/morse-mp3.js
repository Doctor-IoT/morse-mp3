/*! Morse MP3 - text to Morse code to MP3, entirely in the browser (uses lamejs) */
(function (root) {
	'use strict';

	var LEAD_NOISE = 0.5, TAIL_NOISE = 1.0, TAIL_CLEAN = 0.15; // seconds

	var LETTERS = {
		A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
		I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
		Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
		Y: '-.--', Z: '--..'
	};
	var DIGITS = {
		'0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
		'5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.'
	};
	var PUNCT = {
		'.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--',
		'/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
		';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-',
		'"': '.-..-.', '$': '...-..-', '@': '.--.-.'
	};
	// Caratteri accentati con codice proprio (usati solo in modalità "tutti")
	var EXTENDED = {
		'À': '.--.-', 'Å': '.--.-', 'Ä': '.-.-', 'Æ': '.-.-', 'Ç': '-.-..', 'È': '.-..-',
		'É': '..-..', 'Ñ': '--.--', 'Ö': '---.', 'Ø': '---.', 'Ü': '..--', 'Ì': '..-..',
		'Ò': '---.', 'Ù': '..--'
	};

	// Toglie gli accenti (è -> E, ù -> U ...), per le modalità restrittive
	function stripAccents(s) {
		return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
	}

	function codeFor(ch, mode) {
		var up = ch.toUpperCase();
		if (mode === 'all' && EXTENDED[up]) { return EXTENDED[up]; }
		var base = stripAccents(up);
		if (base.length !== 1) { return null; }
		if (LETTERS[base]) { return LETTERS[base]; }
		if (DIGITS[base]) { return DIGITS[base]; }
		if (mode !== 'alnum' && PUNCT[base]) { return PUNCT[base]; }
		return null;
	}

	/**
	 * Converte il testo in un array di parole, ciascuna array di codici morse (stringhe di . e -).
	 * Caratteri non ammessi dal filtro/non codificabili vengono ignorati.
	 */
	function textToMorse(text, mode) {
		var words = text.split(/\s+/), out = [];
		for (var w = 0; w < words.length; w++) {
			var chars = Array.from(words[w]), codes = [];
			for (var i = 0; i < chars.length; i++) {
				var c = codeFor(chars[i], mode);
				if (c) { codes.push(c); }
			}
			if (codes.length) { out.push(codes); }
		}
		return out;
	}

	function morseToString(words) {
		return words.map(function (w) { return w.join(' '); }).join(' / ');
	}

	/** Pseudo-random generator (mulberry32): seedable, so tests are reproducible. */
	function makeRng(seed) {
		var a = seed | 0;
		return function () {
			a = (a + 0x6D2B79F5) | 0;
			var t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	/**
	 * HF band noise generator, returns a function giving one sample (about unit RMS) per call.
	 * kind 'white'  : Gaussian noise through a receiver passband (300-2700 Hz), like receiver hiss.
	 * kind 'static' : same, plus slow AGC-like level changes and random atmospheric crackles (QRN),
	 *                 typical of the 80 m band at night.
	 */
	function makeNoise(kind, sr, rand, filter, pitch) {
		var dt = 1 / sr, i;
		// Biquad sections (RBJ cookbook), direct form I
		function biquad(b0, b1, b2, a0, a1, a2) {
			b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
			var x1 = 0, x2 = 0, y1 = 0, y2 = 0;
			return function (x) {
				var y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
				x2 = x1; x1 = x; y2 = y1; y1 = y;
				return y;
			};
		}
		function hp(fc, q) {
			var w = 2 * Math.PI * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
			return biquad((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
		}
		function lp(fc, q) {
			var w = 2 * Math.PI * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
			return biquad((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al);
		}
		// Band-pass with constant 0 dB peak gain; bw is the -3 dB width of one stage
		function bandpass(f0, bw) {
			var w = 2 * Math.PI * f0 / sr, al = Math.sin(w) / (2 * (f0 / bw));
			return biquad(al, 0, -al, 1 + al, -2 * Math.cos(w), 1 - al);
		}
		// Receiver filter: 'wide' = SSB passband 300-2700 Hz (4th-order Butterworth edges),
		// 'narrow' = CW filter about 500 Hz wide centred on the pitch, 'none' = full band.
		function passband() {
			var f;
			if (filter === 'none') {
				return function (x) { return x; };
			}
			if (filter === 'narrow') {
				f = [bandpass(pitch, 1050), bandpass(pitch, 1050), bandpass(pitch, 1050)]; // 3 stages
			} else {
				f = [hp(300, 0.5412), hp(300, 1.3066), lp(2700, 0.5412), lp(2700, 1.3066)];
			}
			return function (x) { for (var j = 0; j < f.length; j++) { x = f[j](x); } return x; };
		}
		function gauss() {
			return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
		}
		// Calibration: measure the RMS of the filtered noise so that the output has RMS = 1
		var cal = passband(), acc = 0;
		for (i = 0; i < sr; i++) { var c = cal(gauss()); acc += c * c; }
		var k = 1 / Math.sqrt(acc / sr), f = passband();

		if (kind !== 'static') {
			return function () { return k * f(gauss()); };
		}
		var aL = 1 - Math.exp(-2 * Math.PI * 0.2 * dt);        // slow level wander, ~0.2 Hz
		var sdL = Math.sqrt(aL / (2 - aL)), slow = 0;
		var e = 0, decay = Math.exp(-dt / 0.006), rate = 6 * dt; // ~6 crackles per second, ~6 ms decay
		return function () {
			slow += aL * (gauss() - slow);
			var level = Math.exp(0.25 * slow / sdL);
			if (rand() < rate) { e = Math.max(e, 0.5 + 4 * Math.pow(rand(), 3)); }
			e *= decay;
			return k * f(gauss() * (level + e));
		};
	}

	/**
	 * Block-wise audio source. Standard PARIS timing:
	 * dot = 1.2/WPM s; dash = 3 dots; gap between marks = 1; between letters = 3; between words = 7.
	 * opts (optional): { noise: 'none'|'white'|'static', filter: 'wide'|'narrow'|'none', snr: dB (signal RMS vs noise RMS
	 * measured in the filter bandwidth), qsb: bool, seed: int }
	 * read(n) returns the next n 16-bit mono PCM samples (fewer at the end, null when finished).
	 */
	function createSource(words, wpm, pitch, sampleRate, opts) {
		opts = opts || {};
		var kind = (opts.noise === 'white' || opts.noise === 'static') ? opts.noise : null;
		var dot = 1.2 / wpm;
		var rs = Math.round(Math.min(0.005, dot / 4) * sampleRate);
		var events = [], total = 0, w, l, s;

		if (kind) { events.push([0, Math.round(LEAD_NOISE * sampleRate)]); } // noise before the first character
		for (w = 0; w < words.length; w++) {
			if (w > 0) { events.push([0, Math.round(7 * dot * sampleRate)]); }
			for (l = 0; l < words[w].length; l++) {
				if (l > 0) { events.push([0, Math.round(3 * dot * sampleRate)]); }
				var code = words[w][l];
				for (s = 0; s < code.length; s++) {
					if (s > 0) { events.push([0, Math.round(dot * sampleRate)]); }
					events.push([1, Math.round((code[s] === '.' ? 1 : 3) * dot * sampleRate)]);
				}
			}
		}
		events.push([0, Math.round((kind ? TAIL_NOISE : TAIL_CLEAN) * sampleRate)]); // final silence/noise
		events.forEach(function (ev) { total += ev[1]; });

		// Levels: without noise the tone is at 0.8 full scale. With noise the SNR is signal RMS / noise RMS,
		// and the mix is scaled so that noise peaks stay inside the 16-bit range.
		var sigAmp = 0.8 * 32767, noiseRms = 0, noiseFn = null;
		if (kind) {
			var snr = isFinite(opts.snr) ? opts.snr : 5;
			noiseRms = (1 / Math.SQRT2) / Math.pow(10, snr / 20);
			var g = 0.9 / (1 + (kind === 'static' ? 6 : 4) * noiseRms);
			sigAmp = g * 32767;
			noiseRms = noiseRms * g * 32767;
			var rand = makeRng(isFinite(opts.seed) ? opts.seed : Math.floor(Math.random() * 4294967296));
			noiseFn = makeNoise(kind, sampleRate, rand, opts.filter, pitch);
			if (opts.qsb) {
				var f1 = 0.1 + 0.15 * rand(), f2 = 0.27 + 0.23 * rand(), p1 = 6.2832 * rand(), p2 = 6.2832 * rand();
			}
		}

		var idx = 0, off = 0, done = 0;
		return {
			total: total,
			seconds: total / sampleRate,
			done: function () { return done; },
			read: function (n) {
				n = Math.min(n, total - done);
				if (n <= 0) { return null; }
				var out = new Int16Array(n), k = 0, i;
				while (k < n) {
					var ev = events[idx], len = ev[1], take = Math.min(n - k, len - off);
					if (ev[0]) {
						for (i = 0; i < take; i++) {
							var t = off + i, env = 1;
							if (t < rs) { env = t / rs; } else if (t > len - rs) { env = (len - t) / rs; }
							out[k + i] = Math.round(sigAmp * env * Math.sin(2 * Math.PI * pitch * t / sampleRate));
						}
					}
					k += take; off += take;
					if (off >= len) { idx++; off = 0; }
				}
				if (noiseFn) {
					for (i = 0; i < n; i++) {
						var sig = out[i];
						if (opts.qsb && sig) {
							var ts = (done + i) / sampleRate;
							var m = 0.6 * Math.sin(6.2832 * f1 * ts + p1) + 0.4 * Math.sin(6.2832 * f2 * ts + p2);
							sig *= 0.15 + 0.85 * (0.5 + 0.5 * m); // QSB: slow fading, never below about -16 dB
						}
						var v = Math.round(sig + noiseRms * noiseFn());
						out[i] = v > 32767 ? 32767 : (v < -32768 ? -32768 : v);
					}
				}
				done += n;
				return out;
			}
		};
	}

	/** Durata stimata in secondi, senza generare audio. */
	function estimateSeconds(words, wpm, withNoise) {
		var dot = 1.2 / wpm, u = 0, w, l, s;
		for (w = 0; w < words.length; w++) {
			if (w > 0) { u += 7; }
			for (l = 0; l < words[w].length; l++) {
				if (l > 0) { u += 3; }
				var code = words[w][l];
				for (s = 0; s < code.length; s++) {
					u += (s > 0 ? 1 : 0) + (code[s] === '.' ? 1 : 3);
				}
			}
		}
		return u * dot + (withNoise ? LEAD_NOISE + TAIL_NOISE : TAIL_CLEAN);
	}

	/** Codifica a blocchi, cedendo il controllo al browser ogni tanto. Restituisce una Promise<Int8Array[]>. */
	function encodeSource(source, sampleRate, lib, onProgress, kbps) {
		return new Promise(function (resolve, reject) {
			var enc = new lib.Mp3Encoder(1, sampleRate, kbps || 32), parts = [], block = 1152, perTick = 400;
			function tick() {
				try {
					for (var n = 0; n < perTick; n++) {
						var pcm = source.read(block);
						if (!pcm) {
							var last = enc.flush();
							if (last.length) { parts.push(new Int8Array(last)); }
							return resolve(parts);
						}
						var buf = enc.encodeBuffer(pcm);
						if (buf.length) { parts.push(new Int8Array(buf)); }
					}
					if (onProgress) { onProgress(source.done() / source.total); }
					setTimeout(tick, 0);
				} catch (e) { reject(e); }
			}
			tick();
		});
	}

	/* ---------- Testi dell'interfaccia / UI strings ---------- */
	var I18N = {
		en: {
			text_label: 'Text to convert',
			placeholder: 'Paste your text here…',
			speed: 'Speed',
			pitch: 'Pitch (tone frequency)',
			chars: 'Characters to use',
			noise: 'HF band noise',
			noise_none: 'None (clean signal)',
			noise_white: 'Receiver hiss',
			noise_static: 'Hiss with QRN crackle (80 m at night)',
			filter: 'Receiver filter',
			filter_wide: 'Wide (SSB, 300–2700 Hz)',
			filter_narrow: 'Narrow (CW, about 500 Hz)',
			filter_none: 'None (full band)',
			snr: 'Signal-to-noise ratio',
			qsb: 'Simulate QSB (slow fading)',
			opt_all: 'All characters found in the text',
			opt_alnum: 'Letters and numbers only',
			opt_punct: 'Letters, numbers and punctuation',
			convert: 'Convert to MP3',
			download: 'Download MP3',
			show_code: 'Show the Morse code',
			lang_label: 'Language',
			limit_reached: 'Limit of {0} characters reached: extra text is discarded.',
			nothing: 'No convertible characters in the text (with the chosen filter).',
			no_encoder: 'MP3 encoder not loaded.',
			too_long: 'Audio too long (about {0} minutes, maximum {1}). Shorten the text or increase the speed.',
			converting: 'Converting… {0}%',
			done: 'Done: duration {0} s.',
			error: 'Error during conversion.'
		},
		it: {
			text_label: 'Testo da convertire',
			placeholder: 'Incolla qui il testo…',
			speed: 'Velocità',
			pitch: 'Pitch (frequenza della nota)',
			chars: 'Caratteri da usare',
			noise: 'Disturbi di banda HF',
			noise_none: 'Nessuno (segnale pulito)',
			noise_white: 'Fruscio del ricevitore',
			noise_static: 'Fruscio con QRN (80 m di notte)',
			filter: 'Filtro del ricevitore',
			filter_wide: 'Largo (SSB, 300–2700 Hz)',
			filter_narrow: 'Stretto (CW, circa 500 Hz)',
			filter_none: 'Nessuno (tutta la banda)',
			snr: 'Rapporto segnale/rumore',
			qsb: 'Simula QSB (evanescenza lenta)',
			opt_all: 'Tutti i caratteri presenti nel testo',
			opt_alnum: 'Solo lettere e numeri',
			opt_punct: 'Lettere, numeri e punteggiatura',
			convert: 'Converti in MP3',
			download: 'Scarica MP3',
			show_code: 'Mostra il codice Morse',
			lang_label: 'Lingua',
			limit_reached: 'Limite di {0} caratteri raggiunto: il testo in eccesso viene scartato.',
			nothing: 'Nessun carattere convertibile nel testo (con il filtro scelto).',
			no_encoder: 'Encoder MP3 non caricato.',
			too_long: 'Audio troppo lungo (circa {0} minuti, massimo {1}). Accorcia il testo o aumenta la velocità.',
			converting: 'Conversione in corso… {0}%',
			done: 'Fatto: durata {0} s.',
			error: 'Errore durante la conversione.'
		}
	};

	var api = {
		textToMorse: textToMorse,
		morseToString: morseToString,
		createSource: createSource,
		makeRng: makeRng,
		estimateSeconds: estimateSeconds,
		encodeSource: encodeSource,
		I18N: I18N
	};
	if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
	root.MorseMP3 = api;

	/* ---------- UI ---------- */
	if (typeof document === 'undefined') { return; }

	function fmt(str, args) {
		return str.replace(/\{(\d)\}/g, function (m, i) { return args[i]; });
	}

	function init(box) {
		var $ = function (sel) { return box.querySelector(sel); };
		var form = $('.morse-mp3__form'), text = $('.morse-mp3__text');
		var wpm = $('.morse-mp3__wpm'), pitch = $('.morse-mp3__pitch'), mode = $('.morse-mp3__mode');
		var status = $('.morse-mp3__status'), result = $('.morse-mp3__result');
		var audio = $('.morse-mp3__audio'), dl = $('.morse-mp3__download'), pre = $('.morse-mp3__code');
		var btn = $('.morse-mp3__btn'), langSel = $('.morse-mp3__lang');
		var noiseSel = $('.morse-mp3__noise'), filterSel = $('.morse-mp3__filter'), snr = $('.morse-mp3__snr'), qsb = $('.morse-mp3__qsb');
		var lastUrl = null;

		var lang = box.getAttribute('data-lang');
		if (!I18N[lang]) {
			lang = /^it/i.test((navigator.language || '')) ? 'it' : 'en';
		}
		function t(key, args) {
			var str = (I18N[lang] && I18N[lang][key]) || I18N.en[key];
			return args ? fmt(str, args) : str;
		}
		function applyLang() {
			Array.prototype.forEach.call(box.querySelectorAll('[data-i18n]'), function (el) {
				el.textContent = t(el.getAttribute('data-i18n'));
			});
			text.setAttribute('placeholder', t('placeholder'));
			box.setAttribute('lang', lang);
			if (langSel) { langSel.value = lang; }
			status.textContent = '';
		}
		if (langSel) {
			langSel.addEventListener('change', function () { lang = langSel.value; applyLang(); });
		}
		applyLang();

		function bind(input, out) {
			var o = $(out);
			input.addEventListener('input', function () { o.textContent = input.value; });
		}
		bind(wpm, '.morse-mp3__wpm-out');
		bind(pitch, '.morse-mp3__pitch-out');
		bind(snr, '.morse-mp3__snr-out');
		var initialNoise = box.getAttribute('data-noise');
		if (initialNoise && /^(none|white|static)$/.test(initialNoise)) { noiseSel.value = initialNoise; }
		var initialFilter = box.getAttribute('data-filter');
		if (initialFilter && /^(wide|narrow|none)$/.test(initialFilter)) { filterSel.value = initialFilter; }
		function syncNoise() { filterSel.disabled = snr.disabled = qsb.disabled = (noiseSel.value === 'none'); }
		noiseSel.addEventListener('change', syncNoise);
		syncNoise();

		text.addEventListener('input', function () {
			var max = parseInt(box.getAttribute('data-max'), 10) || 5000;
			$('.morse-mp3__count').textContent = text.value.length;
			status.textContent = text.value.length >= max ? t('limit_reached', [max]) : '';
		});

		form.addEventListener('submit', function (ev) {
			ev.preventDefault();
			var max = parseInt(box.getAttribute('data-max'), 10) || 5000;
			var maxMin = parseFloat(box.getAttribute('data-maxmin')) || 20;
			var words = textToMorse(text.value.slice(0, max), mode.value);
			result.hidden = true;
			if (!words.length) { status.textContent = t('nothing'); return; }
			if (!root.lamejs) { status.textContent = t('no_encoder'); return; }
			var noisy = noiseSel.value !== 'none';
			var est = estimateSeconds(words, +wpm.value, noisy);
			if (est > maxMin * 60) {
				status.textContent = t('too_long', [Math.round(est / 60), maxMin]);
				return;
			}
			btn.disabled = true;
			status.textContent = t('converting', [0]);
			var sr = 16000, src = createSource(words, +wpm.value, +pitch.value, sr,
				{ noise: noiseSel.value, filter: filterSel.value, snr: +snr.value, qsb: qsb.checked });
			encodeSource(src, sr, root.lamejs, function (p) {
				status.textContent = t('converting', [Math.round(p * 100)]);
			}, noisy ? 64 : 32).then(function (parts) {
				var blob = new Blob(parts, { type: 'audio/mpeg' });
				if (lastUrl) { URL.revokeObjectURL(lastUrl); }
				lastUrl = URL.createObjectURL(blob);
				audio.src = lastUrl;
				dl.href = lastUrl;
				pre.textContent = morseToString(words);
				result.hidden = false;
				status.textContent = t('done', [src.seconds.toFixed(1)]);
			}).catch(function () {
				status.textContent = t('error');
			}).then(function () { btn.disabled = false; });
		});
	}

	document.addEventListener('DOMContentLoaded', function () {
		Array.prototype.forEach.call(document.querySelectorAll('.morse-mp3'), init);
	});
})(typeof window !== 'undefined' ? window : globalThis);
