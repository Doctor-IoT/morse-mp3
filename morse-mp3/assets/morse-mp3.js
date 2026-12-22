/*! Morse MP3 - text to Morse code to MP3, entirely in the browser (uses lamejs) */
(function (root) {
	'use strict';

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

	/**
	 * Sorgente audio a blocchi. Temporizzazione standard PARIS:
	 * punto = 1.2/WPM s; linea = 3 punti; pausa tra segni = 1; tra lettere = 3; tra parole = 7.
	 * read(n) restituisce i prossimi n campioni PCM 16 bit mono (meno alla fine, null a fine audio).
	 */
	function createSource(words, wpm, pitch, sampleRate) {
		var dot = 1.2 / wpm;
		var rs = Math.round(Math.min(0.005, dot / 4) * sampleRate);
		var events = [], total = 0, w, l, s;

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
		events.push([0, Math.round(0.15 * sampleRate)]); // silenzio finale
		events.forEach(function (e) { total += e[1]; });

		var amp = 0.8 * 32767, idx = 0, off = 0, done = 0;
		return {
			total: total,
			seconds: total / sampleRate,
			done: function () { return done; },
			read: function (n) {
				n = Math.min(n, total - done);
				if (n <= 0) { return null; }
				var out = new Int16Array(n), k = 0;
				while (k < n) {
					var ev = events[idx], len = ev[1], take = Math.min(n - k, len - off);
					if (ev[0]) {
						for (var i = 0; i < take; i++) {
							var t = off + i, env = 1;
							if (t < rs) { env = t / rs; } else if (t > len - rs) { env = (len - t) / rs; }
							out[k + i] = Math.round(amp * env * Math.sin(2 * Math.PI * pitch * t / sampleRate));
						}
					}
					k += take; off += take;
					if (off >= len) { idx++; off = 0; }
				}
				done += n;
				return out;
			}
		};
	}

	/** Durata stimata in secondi, senza generare audio. */
	function estimateSeconds(words, wpm) {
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
		return u * dot + 0.15;
	}

	/** Codifica a blocchi, cedendo il controllo al browser ogni tanto. Restituisce una Promise<Int8Array[]>. */
	function encodeSource(source, sampleRate, lib, onProgress) {
		return new Promise(function (resolve, reject) {
			var enc = new lib.Mp3Encoder(1, sampleRate, 32), parts = [], block = 1152, perTick = 400;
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
			var est = estimateSeconds(words, +wpm.value);
			if (est > maxMin * 60) {
				status.textContent = t('too_long', [Math.round(est / 60), maxMin]);
				return;
			}
			btn.disabled = true;
			status.textContent = t('converting', [0]);
			var sr = 16000, src = createSource(words, +wpm.value, +pitch.value, sr);
			encodeSource(src, sr, root.lamejs, function (p) {
				status.textContent = t('converting', [Math.round(p * 100)]);
			}).then(function (parts) {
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
