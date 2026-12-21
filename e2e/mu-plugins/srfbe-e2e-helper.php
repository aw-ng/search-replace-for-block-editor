<?php
/**
 * Plugin Name: SRFBE E2E Helper
 * Description: Test-only helpers for the Search & Replace for Block Editor e2e suite. NEVER install on a real site.
 *
 * This file is mapped into the e2e wp-env instance only (see e2e/.wp-env.json).
 * It lets the Playwright suite:
 *
 * - read/write/delete the plugin's `search_replace_for_block_editor` option,
 * - switch on the plugin's developer hooks (JS and PHP) one scenario at a time,
 * - change the current user's locale (translations),
 * - edit a custom post type in the block editor (`srfbe_book`),
 * - record what the plugin's JS hooks receive (`window.srfbeE2E`).
 *
 * @package SearchReplaceForBlockEditor
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const SRFBE_E2E_OPTION       = 'search_replace_for_block_editor';
const SRFBE_E2E_HOOKS_OPTION = 'srfbe_e2e_hooks';
const SRFBE_E2E_HANDLE       = 'search-replace-for-block-editor';

/**
 * Is a given developer hook scenario switched on?
 *
 * @param string $hook Scenario key.
 * @return bool
 */
function srfbe_e2e_hook_enabled( string $hook ): bool {
	return in_array( $hook, (array) get_option( SRFBE_E2E_HOOKS_OPTION, [] ), true );
}

/**
 * A custom post type, to prove the plugin works beyond posts & pages.
 */
add_action(
	'init',
	static function () {
		register_post_type(
			'srfbe_book',
			[
				'label'        => 'Books',
				'public'       => true,
				'show_in_rest' => true,
				'supports'     => [ 'title', 'editor' ],
			]
		);
	}
);

/**
 * PHP developer hook: `srfbe_form_fields` adds a field group to the settings page.
 */
add_filter(
	'srfbe_form_fields',
	static function ( $fields ) {
		if ( srfbe_e2e_hook_enabled( 'form_fields' ) ) {
			$fields['srfbe_e2e_options'] = [
				'heading'  => 'E2E Options',
				'controls' => [
					'srfbe_e2e_flag' => [
						'control' => 'checkbox',
						'label'   => 'E2E Custom Field',
						'summary' => 'Added through srfbe_form_fields.',
					],
				],
			];
		}
		return $fields;
	}
);

/**
 * JS developer hooks.
 *
 * Printed inline right *before* the plugin's script (which depends on
 * `wp-hooks`), so filters applied while the plugin boots
 * (`excludedPostTypes`, `blocks.registerBlockType`) see them too.
 *
 * `window.srfbeE2E` always records what the plugin passes to its own hooks:
 *
 * - `events`:   every `afterSearchReplace` payload,
 * - `patterns`: every RegExp built for a search (source + flags).
 */
add_action(
	'enqueue_block_editor_assets',
	static function () {
		if ( ! wp_script_is( SRFBE_E2E_HANDLE, 'enqueued' ) ) {
			return;
		}

		$scenarios = array_values( (array) get_option( SRFBE_E2E_HOOKS_OPTION, [] ) );

		$js = <<<'JS'
( function ( hooks, scenarios ) {
	var on = function ( s ) { return scenarios.indexOf( s ) !== -1; };
	var ns = 'srfbe-e2e';
	var p  = 'search-replace-for-block-editor.';

	window.srfbeE2E = { scenarios: scenarios, events: [], patterns: [] };

	hooks.addAction( p + 'afterSearchReplace', ns, function ( params ) {
		window.srfbeE2E.events.push( {
			replacements: params.replacements,
			searchInput: params.searchInput,
			replaceInput: params.replaceInput,
			pattern: { source: params.pattern.source, flags: params.pattern.flags },
			status: params.status,
			isCaseSensitive: !! params.isCaseSensitive,
			isRegexExpression: !! params.isRegexExpression,
			hasSrfbe: !! params.srfbe && !! params.srfbe.wpVersion
		} );
	} );

	if ( on( 'exclude_post' ) ) {
		hooks.addFilter( p + 'excludedPostTypes', ns, function ( types ) {
			return types.concat( [ 'post' ] );
		} );
	}

	if ( on( 'allowed_blocks_paragraph_only' ) ) {
		hooks.addFilter( p + 'allowedBlocks', ns, function () {
			return [ 'core/paragraph' ];
		} );
	}

	if ( on( 'button_block_support' ) ) {
		hooks.addFilter( p + 'allowedBlocks', ns, function ( blocks ) {
			return blocks.concat( [ 'core/button' ] );
		} );
		hooks.addAction( p + 'replaceBlockAttribute', ns, function ( replaceBlockAttribute, name, args ) {
			if ( 'core/button' === name ) {
				replaceBlockAttribute( args, 'text' );
			}
		} );
	}

	if ( on( 'case_sensitive' ) ) {
		hooks.addFilter( p + 'caseSensitive', ns, function () {
			return true;
		} );
	}

	if ( on( 'shortcut_shift' ) ) {
		hooks.addFilter( p + 'keyboardShortcut', ns, function () {
			return { modifier: 'primaryShift', character: 'f' };
		} );
	}

	if ( on( 'regex_whole_word' ) ) {
		hooks.addFilter( p + 'regexPattern', ns, function ( pattern, rawPattern, params ) {
			var escaped = params.searchInput.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
			return new RegExp( '\\b' + escaped + '\\b', pattern.flags );
		} );
	}

	if ( on( 'protect_headings' ) ) {
		hooks.addFilter( p + 'handleAttributeReplacement', ns, function ( result, args ) {
			return 'core/heading' === args.name ? { newAttr: result.newAttr, isChanged: false } : result;
		}, 20 );
	}

	// Record the final pattern (runs after every other regexPattern filter).
	hooks.addFilter( p + 'regexPattern', ns + '/recorder', function ( pattern ) {
		window.srfbeE2E.patterns.push( { source: pattern.source, flags: pattern.flags } );
		return pattern;
	}, 999 );
} )( window.wp.hooks, %s );
JS;

		wp_add_inline_script( SRFBE_E2E_HANDLE, sprintf( $js, wp_json_encode( $scenarios ) ), 'before' );
	},
	20
);

/**
 * Test-only REST API (admins only).
 */
add_action(
	'rest_api_init',
	static function () {
		$ns    = 'srfbe-e2e/v1';
		$admin = static fn() => current_user_can( 'manage_options' );

		// Plugin options (wrapped, so that a missing option serialises as `null`).
		register_rest_route(
			$ns,
			'/options',
			[
				[
					'methods'             => 'GET',
					'permission_callback' => $admin,
					'callback'            => static fn() => rest_ensure_response( [ 'options' => get_option( SRFBE_E2E_OPTION, null ) ] ),
				],
				[
					'methods'             => 'POST',
					'permission_callback' => $admin,
					'callback'            => static function ( WP_REST_Request $request ) {
						$options = $request->get_param( 'options' );
						if ( null === $options ) {
							delete_option( SRFBE_E2E_OPTION );
						} else {
							update_option( SRFBE_E2E_OPTION, (array) $options );
						}
						return rest_ensure_response( [ 'options' => get_option( SRFBE_E2E_OPTION, null ) ] );
					},
				],
			]
		);

		// Developer hook scenarios.
		register_rest_route(
			$ns,
			'/hooks',
			[
				'methods'             => 'POST',
				'permission_callback' => $admin,
				'callback'            => static function ( WP_REST_Request $request ) {
					update_option( SRFBE_E2E_HOOKS_OPTION, array_values( (array) $request->get_param( 'hooks' ) ), false );
					return rest_ensure_response( get_option( SRFBE_E2E_HOOKS_OPTION ) );
				},
			]
		);

		// Locale of the current user ('' = site default).
		register_rest_route(
			$ns,
			'/locale',
			[
				'methods'             => 'POST',
				'permission_callback' => $admin,
				'callback'            => static function ( WP_REST_Request $request ) {
					$locale = (string) $request->get_param( 'locale' );
					if ( '' === $locale ) {
						delete_user_meta( get_current_user_id(), 'locale' );
					} else {
						update_user_meta( get_current_user_id(), 'locale', $locale );
					}
					return rest_ensure_response( [ 'locale' => get_user_locale() ] );
				},
			]
		);

		// Delete every srfbe_book (requestUtils.deleteAllPosts only covers posts).
		register_rest_route(
			$ns,
			'/books',
			[
				'methods'             => 'DELETE',
				'permission_callback' => $admin,
				'callback'            => static function () {
					$ids = get_posts(
						[
							'post_type'   => 'srfbe_book',
							'post_status' => 'any',
							'numberposts' => -1,
							'fields'      => 'ids',
						]
					);
					foreach ( $ids as $id ) {
						wp_delete_post( $id, true );
					}
					return rest_ensure_response( [ 'deleted' => count( $ids ) ] );
				},
			]
		);
	}
);
