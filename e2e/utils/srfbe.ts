import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';

/**
 * The plugin, as RequestUtils (de)activates it: the kebab-cased plugin *name*
 * ("Search and Replace for Block Editor"), not its folder.
 */
export const PLUGIN_SLUG = 'search-and-replace-for-block-editor';

/** The plugin's option name and the keys the settings page saves. */
export const OPTION_NAME = 'search_replace_for_block_editor';

export const SETTING_KEYS = [
	'case_matching',
	'regex_matching',
	'save_post',
	'close_modal',
	'use_shortcut',
] as const;

export type SettingKey = ( typeof SETTING_KEYS )[ number ];

/** Shape of the plugin's `search_replace_for_block_editor` option. */
export type SrfbeOptions = Partial< Record< SettingKey | string, string > >;

/** Values of the plugin's localized `window.srfbe` object. */
export type SrfbeGlobal = {
	wpVersion: string;
	postType: string | false | null;
	isShortcutEnabled: string | null;
	isCaseMatchingEnabled: string | null;
	isRegexMatchingEnabled: string | null;
	isWordMatchingEnabled: string | null;
	isCloseModalEnabled: string | null;
	isSavePostEnabled: string | null;
};

/** Developer hook scenarios toggled through the helper mu-plugin. */
export type HookScenario =
	| 'exclude_post'
	| 'allowed_blocks_paragraph_only'
	| 'button_block_support'
	| 'case_sensitive'
	| 'shortcut_shift'
	| 'regex_whole_word'
	| 'protect_headings'
	| 'form_fields';

/** A block, as `editor.insertBlock()` / `editor.getBlocks()` represent it. */
export type BlockRepresentation = {
	name: string;
	attributes?: Record< string, unknown >;
	innerBlocks?: BlockRepresentation[];
};

export type Post = { id: number; link: string };

/**
 * Thin client for the e2e helper mu-plugin (`srfbe-e2e/v1`) plus WordPress
 * REST shortcuts used across the suite.
 */
export class Srfbe {
	constructor( public readonly requestUtils: RequestUtils ) {}

	private rest< T >(
		method: 'GET' | 'POST' | 'DELETE',
		route: string,
		data?: object
	): Promise< T > {
		return this.requestUtils.rest< T >( {
			method,
			path: `/srfbe-e2e/v1${ route }`,
			data,
		} );
	}

	async assertHelperInstalled() {
		try {
			await this.rest( 'GET', '/options' );
		} catch ( e ) {
			throw new Error(
				'The SRFBE e2e helper mu-plugin is not reachable. Start the environment from the e2e folder ' +
					'(`yarn env:start`) so that `mu-plugins/srfbe-e2e-helper.php` is mapped.\n' +
					String( e )
			);
		}
	}

	/* ------------------------------------------------------------------ */
	/* Options                                                             */
	/* ------------------------------------------------------------------ */

	async getOptions() {
		return (
			await this.rest< { options: SrfbeOptions | null } >(
				'GET',
				'/options'
			)
		).options;
	}

	/** Replace the whole option. Pass `null` to delete it (= a fresh install). */
	async setOptions( options: SrfbeOptions | null ) {
		return (
			await this.rest< { options: SrfbeOptions | null } >(
				'POST',
				'/options',
				{ options }
			)
		).options;
	}

	/** Switch settings on (`true` → 'on') or off (`false` → ''), like the settings page saves them. */
	async setSettings( settings: Partial< Record< SettingKey, boolean > > ) {
		const options: SrfbeOptions = {};
		for ( const key of SETTING_KEYS ) {
			options[ key ] = settings[ key ] ? 'on' : '';
		}
		return this.setOptions( options );
	}

	/* ------------------------------------------------------------------ */
	/* Developer hooks & locale                                            */
	/* ------------------------------------------------------------------ */

	setHooks( hooks: HookScenario[] ) {
		return this.rest( 'POST', '/hooks', { hooks } );
	}

	setLocale( locale: string ) {
		return this.rest< { locale: string } >( 'POST', '/locale', { locale } );
	}

	/* ------------------------------------------------------------------ */
	/* Content                                                             */
	/* ------------------------------------------------------------------ */

	/** Create an (empty, draft) post of any REST-enabled type. */
	createPost(
		data: { title?: string; content?: string; status?: string } = {},
		type = 'posts'
	) {
		return this.requestUtils.rest< Post >( {
			method: 'POST',
			path: `/wp/v2/${ type }`,
			data: { title: 'SRFBE e2e', status: 'draft', ...data },
		} );
	}

	/** Raw (saved) content of a post, straight from the database. */
	async savedContent( id: number, type = 'posts' ) {
		const post = await this.requestUtils.rest< {
			content: { raw: string };
			title: { raw: string };
		} >( {
			path: `/wp/v2/${ type }/${ id }`,
			params: { context: 'edit' },
		} );
		return { content: post.content.raw, title: post.title.raw };
	}

	/* ------------------------------------------------------------------ */
	/* Housekeeping                                                        */
	/* ------------------------------------------------------------------ */

	async resetSite() {
		await this.setHooks( [] );
		await this.setOptions( null );
		await this.setLocale( '' );
		await this.requestUtils.deleteAllPosts();
		await this.requestUtils.deleteAllPages();
		await this.rest( 'DELETE', '/books' );
		await this.quietEditor();
	}

	/**
	 * Editor preferences of the admin, so that no welcome guide or
	 * "Choose a pattern" (new pages) modal covers the editor.
	 */
	quietEditor() {
		return this.requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/users/me',
			data: {
				meta: {
					persisted_preferences: {
						core: {
							enableChoosePatternModal: false,
							fixedToolbar: false,
						},
						'core/edit-post': {
							welcomeGuide: false,
							fullscreenMode: false,
						},
						_modified: new Date().toISOString(),
					},
				},
			},
		} );
	}
}

/* ---------------------------------------------------------------------- */
/* Block builders                                                          */
/* ---------------------------------------------------------------------- */

export const paragraph = ( content: string ): BlockRepresentation => ( {
	name: 'core/paragraph',
	attributes: { content },
} );

export const heading = (
	content: string,
	level = 2
): BlockRepresentation => ( {
	name: 'core/heading',
	attributes: { content, level },
} );

export const list = ( ...items: string[] ): BlockRepresentation => ( {
	name: 'core/list',
	innerBlocks: items.map( ( content ) => ( {
		name: 'core/list-item',
		attributes: { content },
	} ) ),
} );

export const group = (
	...innerBlocks: BlockRepresentation[]
): BlockRepresentation => ( {
	name: 'core/group',
	innerBlocks,
} );

/** Cell, as stored by the core Table block. */
export const cell = (
	content: string,
	tag: 'td' | 'th' = 'td',
	extra: Record< string, unknown > = {}
) => ( {
	content,
	tag,
	...extra,
} );
