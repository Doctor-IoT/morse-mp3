<?php
/**
 * Plugin Name:       Morse MP3
 * Plugin URI:        https://github.com/YOUR-GITHUB-USER/morse-mp3
 * Description:       Adds a [morse_mp3] shortcode: a form that converts pasted text into Morse code audio (MP3), with adjustable speed (WPM), pitch (Hz) and character filter. Conversion runs in the visitor's browser. Interface in English and Italian.
 * Version:           1.2.0
 * Requires at least: 5.0
 * Requires PHP:      7.0
 * Author:            DoctorIoT
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'MORSE_MP3_VERSION', '1.2.0' );

/**
 * Shortcode: [morse_mp3 lang="auto" lang_switch="yes" max_chars="5000" max_minutes="20" wpm="20" pitch="800"]
 *
 * lang        auto (follow the site language), en or it. Default: auto.
 * lang_switch yes/no: show the language selector to visitors. Default: yes.
 * max_chars   maximum number of characters accepted.
 * max_minutes maximum duration of the generated audio.
 * wpm         initial speed (5-40).
 * pitch       initial tone frequency in Hz (500-1200).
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

	$lang = strtolower( $atts['lang'] );
	if ( ! in_array( $lang, array( 'en', 'it' ), true ) ) {
		$lang = ( 0 === strpos( get_locale(), 'it' ) ) ? 'it' : 'en';
	}
	$show_switch = ! in_array( strtolower( $atts['lang_switch'] ), array( 'no', 'false', '0' ), true );

	// Default text is English; the script translates it according to data-lang.
	ob_start();
	?>
	<div class="morse-mp3" data-lang="<?php echo esc_attr( $lang ); ?>" data-max="<?php echo esc_attr( $max ); ?>" data-maxmin="<?php echo esc_attr( $maxmin ); ?>">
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
