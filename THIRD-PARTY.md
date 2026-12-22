# Third-party software

## lamejs 1.2.1

- File: `morse-mp3/assets/lame.min.js` (unmodified build from the npm package `lamejs`)
- Project: https://github.com/zhuker/lamejs (JavaScript port of LAME, https://lame.sourceforge.io/)
- License: LGPL-3.0, full text in `morse-mp3/assets/LICENSE-lamejs-LGPL-3.0.txt`; notes from the LAME project in `morse-mp3/assets/LAME-NOTE.txt`.

The encoder is shipped as a separate, unmodified file, loaded by the plugin as its own script, so it can be replaced with another build of lamejs.
