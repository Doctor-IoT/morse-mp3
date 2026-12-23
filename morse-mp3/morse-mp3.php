<?php
/**
 * Plugin Name:       Morse MP3
 * Plugin URI:        https://github.com/YOUR-GITHUB-USER/morse-mp3
 * Description:       Adds a [morse_mp3] shortcode: a form that converts pasted text into Morse code audio (MP3), with adjustable speed (WPM), pitch (Hz) and character filter. Conversion runs in the visitor's browser. Optional HF band noise (hiss, QRN crackle, QSB fading, receiver filter) for copy practice. Interface in English and Italian.
 * Version:           1.4.0
 * Requires at least: 5.0
 * Requires PHP:      7.0
 * Author:            DoctorIoT
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'MORSE_MP3_VERSION', '1.4.0' );

/**
 * Shortcode: [morse_mp3 lang="auto" lang_switch="yes" max_chars="5000" max_minutes="20" wpm="20" pitch="800" noise="none" filter="wide" snr="5"]
 *
 * lang        auto (follow the site language), en or it. Default: auto.
 * lang_switch yes/no: show the language selector to visitors. Default: yes.
 * max_chars   maximum number of characters accepted.
 * max_minutes maximum duration of the generated audio.
 * wpm         initial speed (5-40).
 * pitch       initial tone frequency in Hz (500-1200).
 * noise       initial noise type: none, white (receiver hiss) or static (hiss with QRN crackle).
 * filter      receiver filter applied to the noise: wide (SSB, 300-2700 Hz), narrow (CW, about 500 Hz) or none.
 * snr         initial signal-to-noise ratio in dB (-10 to 20).
 */
function morse_mp3_shortcode( $atts ) {
	$atts = shortcode_atts(
		array(
			'lang'        => 'auto',
			'lang_switch' => 'yes',
			'max_chars'   => 5000,
			'max_minutes' => 20,
			'wpm'         => 20,
			'pitch'       => 800,
			'noise'       => 'none',
			'filter'      => 'wide',
			'snr'         => 5,
		),
		$atts,
		'morse_mp3'
	);

	$url = plugin_dir_url( __FILE__ ) . 'assets/';

	wp_enqueue_style( 'morse-mp3', $url . 'morse-mp3.css', array(), MORSE_MP3_VERSION );
	wp_enqueue_script( 'morse-mp3-lame', $url . 'lame.min.js', array(), '1.2.1', true );
	wp_enqueue_script( 'morse-mp3', $url . 'morse-mp3.js', array( 'morse-mp3-lame' ), MORSE_MP3_VERSION, true );

	$max    = max( 1, absint( $atts['max_chars'] ) );
	$maxmin = max( 1, absint( $atts['max_minutes'] ) );
	$wpm    = min( 40, max( 5, absint( $atts['wpm'] ) ) );
	$pitch  = min( 1200, max( 500, absint( $atts['pitch'] ) ) );
	$snr    = min( 20, max( -10, intval( $atts['snr'] ) ) );
	$filter = in_array( $atts['filter'], array( 'wide', 'narrow', 'none' ), true ) ? $atts['filter'] : 'wide';
	$noise  = in_array( $atts['noise'], array( 'none', 'white', 'static' ), true ) ? $atts['noise'] : 'none';

	$lang = strtolower( $atts['lang'] );
	if ( ! in_array( $lang, array( 'en', 'it' ), true ) ) {
		$lang = ( 0 === strpos( get_locale(), 'it' ) ) ? 'it' : 'en';
	}
	$show_switch = ! in_array( strtolower( $atts['lang_switch'] ), array( 'no', 'false', '0' ), true );

	// Default text is English; the script translates it according to data-lang.
	ob_start();
	?>
	<div class="morse-mp3" data-lang="<?php echo esc_attr( $lang ); ?>" data-max="<?php echo esc_attr( $max ); ?>" data-maxmin="<?php echo esc_attr( $maxmin ); ?>" data-noise="<?php echo esc_attr( $noise ); ?>" data-filter="<?php echo esc_attr( $filter ); ?>">
		<?php if ( $show_switch ) : ?>
		<div class="morse-mp3__langbar">
			<label for="morse-lang"><span data-i18n="lang_label">Language</span>:</label>
			<select id="morse-lang" class="morse-mp3__lang">
				<option value="en">English</option>
				<option value="it">Italiano</option>
			</select>
		</div>
		<?php endif; ?>
		<form class="morse-mp3__form" novalidate>
			<label for="morse-text" data-i18n="text_label">Text to convert</label>
			<textarea id="morse-text" class="morse-mp3__text" rows="6" maxlength="<?php echo esc_attr( $max ); ?>" placeholder="Paste your text here…" required></textarea>
			<div class="morse-mp3__counter"><span class="morse-mp3__count">0</span> / <?php echo esc_html( $max ); ?></div>

			<label for="morse-wpm">
				<span data-i18n="speed">Speed</span>:
				<strong><span class="morse-mp3__wpm-out"><?php echo esc_html( $wpm ); ?></span> WPM</strong>
			</label>
			<input id="morse-wpm" class="morse-mp3__wpm" type="range" min="5" max="40" step="1" value="<?php echo esc_attr( $wpm ); ?>">

			<label for="morse-pitch">
				<span data-i18n="pitch">Pitch (tone frequency)</span>:
				<strong><span class="morse-mp3__pitch-out"><?php echo esc_html( $pitch ); ?></span> Hz</strong>
			</label>
			<input id="morse-pitch" class="morse-mp3__pitch" type="range" min="500" max="1200" step="10" value="<?php echo esc_attr( $pitch ); ?>">

			<label for="morse-mode" data-i18n="chars">Characters to use</label>
			<select id="morse-mode" class="morse-mp3__mode">
				<option value="all" data-i18n="opt_all">All characters found in the text</option>
				<option value="alnum" data-i18n="opt_alnum">Letters and numbers only</option>
				<option value="punct" data-i18n="opt_punct">Letters, numbers and punctuation</option>
			</select>

			<label for="morse-noise" data-i18n="noise">HF band noise</label>
			<select id="morse-noise" class="morse-mp3__noise">
				<option value="none" data-i18n="noise_none">None (clean signal)</option>
				<option value="white" data-i18n="noise_white">Receiver hiss</option>
				<option value="static" data-i18n="noise_static">Hiss with QRN crackle (80 m at night)</option>
			</select>

			<label for="morse-filter" data-i18n="filter">Receiver filter</label>
			<select id="morse-filter" class="morse-mp3__filter">
				<option value="wide" data-i18n="filter_wide">Wide (SSB, 300–2700 Hz)</option>
				<option value="narrow" data-i18n="filter_narrow">Narrow (CW, about 500 Hz)</option>
				<option value="none" data-i18n="filter_none">None (full band)</option>
			</select>

			<label for="morse-snr">
				<span data-i18n="snr">Signal-to-noise ratio</span>:
				<strong><span class="morse-mp3__snr-out"><?php echo esc_html( $snr ); ?></span> dB</strong>
			</label>
			<input id="morse-snr" class="morse-mp3__snr" type="range" min="-10" max="20" step="1" value="<?php echo esc_attr( $snr ); ?>">

			<label class="morse-mp3__check"><input type="checkbox" class="morse-mp3__qsb"> <span data-i18n="qsb">Simulate QSB (slow fading)</span></label>

			<button type="submit" class="morse-mp3__btn" data-i18n="convert">Convert to MP3</button>
		</form>

		<p class="morse-mp3__status" role="status" aria-live="polite"></p>

		<div class="morse-mp3__result" hidden>
			<audio class="morse-mp3__audio" controls></audio>
			<p><a class="morse-mp3__download" href="#" download="morse.mp3" data-i18n="download">Download MP3</a></p>
			<details>
				<summary data-i18n="show_code">Show the Morse code</summary>
				<pre class="morse-mp3__code"></pre>
			</details>
		</div>
	</div>
	<?php
	return ob_get_clean();
}
add_shortcode( 'morse_mp3', 'morse_mp3_shortcode' );
