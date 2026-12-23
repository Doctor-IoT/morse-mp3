# Morse MP3

Incolla un testo, scegli la velocità (WPM) e il pitch (Hz) e ottieni l'audio in codice Morse in un file **MP3**. Pensato per radioamatori e per chi studia la telegrafia.

Disponibile in due forme:

- **plugin WordPress** (shortcode `[morse_mp3]`);
- **pagina web autonoma** (`standalone/morse.html`): un solo file, senza codice lato server e senza richieste esterne. Funziona su qualsiasi hosting e si può collegare da siti che non permettono plugin (per esempio i blog gratuiti di WordPress.com).

La conversione avviene **interamente nel browser** del visitatore: nulla viene inviato al server e non servono ffmpeg o LAME sull'hosting.

L'interfaccia è disponibile in **italiano e inglese**.

## Funzioni

- Velocità da 5 a 40 WPM (temporizzazione standard PARIS).
- Pitch da 500 a 1200 Hz (predefinito 800 Hz).
- Filtro sui caratteri: tutti quelli presenti nel testo (incluse le lettere accentate con il proprio codice), solo lettere e numeri (accenti eliminati), oppure lettere, numeri e punteggiatura.
- **Disturbi di banda HF** per allenarsi alla copiatura (opzionali):
  - *fruscio del ricevitore*: rumore gaussiano filtrato sulla banda di un ricevitore (circa 300–2700 Hz);
  - *fruscio con QRN*: come sopra, con variazioni lente di livello (tipo AGC) e crepitii atmosferici casuali, tipici degli 80 m di notte;
  - **filtro del ricevitore**: *largo* (SSB, 300–2700 Hz), *stretto* (CW, circa 500 Hz, centrato sul pitch scelto) oppure *nessuno* (tutta la banda);
  - **rapporto segnale/rumore** regolabile da +20 a −10 dB;
  - **QSB** opzionale: evanescenza lenta del segnale.
- Player integrato, download dell'MP3 e visualizzazione del codice Morse generato.
- Uscita MP3 a 16 kHz, mono: 32 kbps per il segnale pulito, 64 kbps con il rumore (il rumore si comprime male).
- I testi lunghi sono elaborati a blocchi con indicatore di avanzamento; un limite di durata configurabile (predefinito 20 minuti) evita di bloccare il browser.

## Plugin WordPress

1. Scarica `morse-mp3.zip` dalla pagina [Releases](../../releases).
2. In WordPress: *Plugin → Aggiungi nuovo → Carica plugin*, carica lo zip e attivalo.
3. Inserisci lo shortcode `[morse_mp3]` in una pagina (blocco *Shortcode* nell'editor a blocchi).

Attributi dello shortcode: `lang` (`auto`, `en`, `it`), `lang_switch` (`yes`/`no`), `max_chars`, `max_minutes`, `wpm`, `pitch`, `noise` (`none`, `white`, `static`), `filter` (`wide`, `narrow`, `none`), `snr` (da −10 a 20 dB). Vedi la tabella nel [README in inglese](README.md#shortcode-attributes).

Esempio: `[morse_mp3 lang="it" wpm="15" pitch="700" noise="static" filter="narrow" snr="3"]`

## Pagina autonoma

Carica `standalone/morse.html` su un qualsiasi server web e collegala dove vuoi. La lingua segue quella del browser e si può cambiare dal selettore.

## Licenza

GPL-2.0-or-later (vedi `LICENSE`). L'encoder lamejs incluso è distribuito con licenza LGPL-3.0, vedi `THIRD-PARTY.md`.
