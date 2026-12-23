# Changelog

## 1.4.0
- Receiver filter option for the noise: wide (SSB, 300–2700 Hz), narrow (CW, about 500 Hz centred on the pitch) or none (full band). New shortcode attribute `filter`.
- The wide filter now has its -3 dB points at 300 and 2700 Hz, as labelled (4th-order Butterworth edges).

## 1.3.0
- Optional HF band noise: receiver hiss, hiss with QRN crackle (80 m at night), adjustable signal-to-noise ratio (−10 to +20 dB) and QSB fading. New shortcode attributes `noise` and `snr`.
- 64 kbps MP3 when noise is on (32 kbps for the clean signal).
- Tests for the measured signal-to-noise ratio and for reproducibility.

## 1.2.0
- Interface in English and Italian, selectable by the visitor (`lang`, `lang_switch` shortcode attributes).
- Plugin description and code comments in English.
- Added GitHub repository files: README, license, tests, release workflow, standalone page build script.

## 1.1.0
- Default pitch 800 Hz, range 500–1200 Hz.
- Audio generated and encoded in chunks with progress indicator; duration limit (`max_minutes`); warning when pasted text is truncated.
- MP3 output at 16 kHz mono, 32 kbps.

## 1.0.0
- First version: `[morse_mp3]` shortcode, speed and pitch sliders, character filter, MP3 output.
