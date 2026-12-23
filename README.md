# Morse MP3

Paste a text, pick the speed (WPM) and the pitch (Hz), and get it back as Morse code audio in an **MP3** file. Built with ham radio operators and CW learners in mind.

Available in two forms:

- a **WordPress plugin** (shortcode `[morse_mp3]`);
- a **standalone web page** (`standalone/morse.html`): a single file, no server-side code, no external requests. It works on any web host, and can be linked from sites where plugins are not allowed (for example free WordPress.com blogs).

The conversion runs **entirely in the visitor's browser**: nothing is sent to the server, and you do not need ffmpeg or LAME on your hosting.

The interface is available in **English and Italian**.

## Features

- Speed from 5 to 40 WPM (standard PARIS timing: dot = 1.2 / WPM seconds, dash = 3 dots, letter gap = 3, word gap = 7).
- Pitch from 500 to 1200 Hz (default 800 Hz), with short ramps to avoid clicks.
- Character filter:
  - all characters found in the text (letters, numbers, punctuation, accented letters with their own code such as È, É, Ä, Ö, Ü, Ñ);
  - letters and numbers only (accents are stripped: è → E);
  - letters, numbers and punctuation.
- **HF band noise** for copy practice (optional):
  - *receiver hiss*: Gaussian noise through a receiver passband (about 300–2700 Hz);
  - *hiss with QRN crackle*: the same, plus slow AGC-like level changes and random atmospheric crackles, typical of the 80 m band at night;
  - **receiver filter**: *wide* (SSB, 300–2700 Hz), *narrow* (CW, about 500 Hz wide, centred on the chosen pitch, so noise and crackles turn into the typical "ringing" around the tone) or *none* (full band);
  - adjustable **signal-to-noise ratio** from +20 to −10 dB (signal RMS vs noise RMS, measured in the bandwidth of the chosen filter);
  - optional **QSB**: slow fading of the signal.
- Built-in player, MP3 download, and view of the generated Morse code.
- MP3 output: 16 kHz, mono, 32 kbps for the clean signal (about 4 KB per second of audio); 64 kbps when noise is on, because noise does not compress well.
- Long texts are generated in chunks with a progress indicator; a configurable duration limit (default 20 minutes) avoids freezing the browser.

## WordPress plugin

1. Download `morse-mp3.zip` from the [Releases](../../releases) page.
2. In WordPress: *Plugins → Add New → Upload Plugin*, upload the zip and activate it.
3. Add the shortcode `[morse_mp3]` to a page (use the *Shortcode* block in the block editor).

Note: uploading plugins requires a self-hosted WordPress or a WordPress.com Business plan (or higher).

### Shortcode attributes

| Attribute     | Default | Meaning                                                              |
|---------------|---------|----------------------------------------------------------------------|
| `lang`        | `auto`  | `auto` (follows the site language: Italian if it is `it_*`, else English), `en` or `it` |
| `lang_switch` | `yes`   | `no` hides the language selector shown to visitors                   |
| `max_chars`   | `5000`  | Maximum number of characters accepted                                |
| `max_minutes` | `20`    | Maximum duration of the generated audio                              |
| `wpm`         | `20`    | Initial speed (5–40)                                                 |
| `pitch`       | `800`   | Initial pitch in Hz (500–1200)                                       |
| `noise`       | `none`  | Initial noise type: `none`, `white` (receiver hiss) or `static` (hiss with QRN crackle) |
| `filter`      | `wide`  | Receiver filter applied to the noise: `wide` (SSB, 300–2700 Hz), `narrow` (CW, about 500 Hz) or `none` |
| `snr`         | `5`     | Initial signal-to-noise ratio in dB (−10 to 20)                      |

Example: `[morse_mp3 lang="en" wpm="15" pitch="700" max_minutes="30" noise="static" filter="narrow" snr="3"]`

## Standalone page

Upload `standalone/morse.html` to any web server (or open it locally) and link to it. The language follows the browser language (Italian or English) and can be changed with the selector.

## Development

```bash
node tests/test.js              # unit tests (Morse table, filters, timing, noise level, MP3 encoding)
python3 tools/build_standalone.py   # regenerates standalone/morse.html from the plugin assets
```

The plugin code lives in `morse-mp3/`:

- `morse-mp3.php` – shortcode and markup
- `assets/morse-mp3.js` – Morse conversion, audio synthesis, MP3 encoding, UI strings (`I18N`)
- `assets/morse-mp3.css` – styles
- `assets/lame.min.js` – bundled [lamejs](https://github.com/zhuker/lamejs) encoder

To add a language, add a block to `I18N` in `morse-mp3.js` (the tests check that all languages have the same keys), an `<option>` to the language selector in `morse-mp3.php` and in `tools/standalone.template.html`, and rebuild the standalone page.

To publish a release: push a tag such as `v1.2.0`; the workflow in `.github/workflows/release.yml` builds `morse-mp3.zip` and attaches it to a GitHub release.

## License

GPL-2.0-or-later (see `LICENSE`). The bundled lamejs encoder is licensed under LGPL-3.0; see `THIRD-PARTY.md`.
