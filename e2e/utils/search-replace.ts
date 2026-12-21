import { expect, type Locator, type Page } from '@playwright/test';
import type { Admin, Editor } from '@wordpress/e2e-test-utils-playwright';

import type { BlockRepresentation, SrfbeGlobal } from './srfbe';

/**
 * Page object for the plugin's UI inside the block editor:
 * the header button, the "Search & Replace" modal and the block toolbar button.
 */
export class SearchReplace {
	/** The plugin's React root, injected into the editor header toolbar. */
	readonly root: Locator;
	readonly headerButton: Locator;

	readonly modal: Locator;
	readonly searchField: Locator;
	readonly replaceField: Locator;
	readonly matchCase: Locator;
	readonly useRegex: Locator;
	readonly replaceButton: Locator;
	readonly doneButton: Locator;
	readonly closeButton: Locator;
	readonly notification: Locator;
	/** Editor notice shown when "Close Modal" is on. */
	readonly replacedNotice: Locator;

	constructor(
		public readonly page: Page,
		public readonly admin: Admin,
		public readonly editor: Editor
	) {
		this.root = page.locator( '#search-replace' );
		this.headerButton = this.root.getByRole( 'button', {
			name: 'Search & Replace',
		} );

		this.modal = page.getByRole( 'dialog', { name: 'Search & Replace' } );
		this.searchField = this.modal.getByRole( 'textbox', {
			name: 'Search',
			exact: true,
		} );
		this.replaceField = this.modal.getByRole( 'textbox', {
			name: 'Replace',
			exact: true,
		} );
		this.matchCase = this.modal.getByLabel( 'Match case' );
		this.useRegex = this.modal.getByLabel( 'Use regular expression' );
		this.replaceButton = this.modal.getByRole( 'button', {
			name: 'Replace',
			exact: true,
		} );
		this.doneButton = this.modal.getByRole( 'button', {
			name: 'Done',
			exact: true,
		} );
		this.closeButton = this.modal.getByRole( 'button', {
			name: 'Close',
			exact: true,
		} );
		this.replacedNotice = page
			.getByRole( 'region', { name: 'Editor content' } )
			.getByText( /item\(s\) replaced successfully\./ );
		this.notification = this.modal.locator(
			'#search-replace-modal__notification'
		);
	}

	/* ------------------------------------------------------------------ */
	/* Editor                                                              */
	/* ------------------------------------------------------------------ */

	/** Open a post in the editor and wait for the plugin to mount. */
	async edit( postId: number ) {
		await this.admin.editPost( postId );
		await this.waitForApp();
	}

	async waitForApp() {
		await expect( this.headerButton ).toBeVisible();
	}

	/** Replace the editor content with these blocks (the post becomes dirty). */
	async setBlocks( blocks: BlockRepresentation[] ) {
		await this.page.waitForFunction(
			() => window?.wp?.blocks && window?.wp?.data
		);
		await this.page.evaluate( ( _blocks ) => {
			const create = ( {
				name,
				attributes = {},
				innerBlocks = [],
			}: any ): any =>
				window.wp.blocks.createBlock(
					name,
					attributes,
					innerBlocks.map( create )
				);
			window.wp.data
				.dispatch( 'core/block-editor' )
				.resetBlocks( _blocks.map( create ) );
		}, blocks );
	}

	/** Blocks as name + attributes (rich text serialised to HTML strings). */
	getBlocks() {
		return this.editor.getBlocks();
	}

	/** Every `content` attribute, depth first, as HTML strings. */
	async contents(): Promise< string[] > {
		const out: string[] = [];
		const walk = ( blocks: BlockRepresentation[] ) => {
			for ( const block of blocks ) {
				if ( typeof block.attributes?.content === 'string' ) {
					out.push( block.attributes.content as string );
				}
				walk( block.innerBlocks ?? [] );
			}
		};
		walk( ( await this.getBlocks() ) as BlockRepresentation[] );
		return out;
	}

	/** Is the edited post dirty (unsaved changes)? */
	isDirty() {
		return this.page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).isEditedPostDirty()
		);
	}

	/** The plugin's localized `window.srfbe` object. */
	globals() {
		return this.page.evaluate(
			() => ( window as any ).srfbe as SrfbeGlobal
		);
	}

	/** What the helper mu-plugin recorded from the plugin's JS hooks. */
	recorded() {
		return this.page.evaluate(
			() =>
				( window as any ).srfbeE2E as {
					scenarios: string[];
					events: any[];
					patterns: { source: string; flags: string }[];
				}
		);
	}

	/** Paragraph (or any block) in the iframed editor canvas, by text. */
	canvasBlock( text: string ) {
		return this.editor.canvas
			.getByRole( 'document' )
			.filter( { hasText: text } )
			.first();
	}

	/* ------------------------------------------------------------------ */
	/* Modal                                                               */
	/* ------------------------------------------------------------------ */

	async open() {
		await this.headerButton.click();
		await expect( this.modal ).toBeVisible();
	}

	async close() {
		await this.doneButton.click();
		await expect( this.modal ).toBeHidden();
	}

	async search( text: string ) {
		await this.searchField.fill( text );
	}

	/** Open the modal (if needed), search, type the replacement and click "Replace". */
	async replace(
		search: string,
		replacement: string,
		opts: { matchCase?: boolean; regex?: boolean } = {}
	) {
		if ( ! ( await this.modal.isVisible() ) ) {
			await this.open();
		}
		if ( undefined !== opts.matchCase ) {
			await this.setToggle( this.matchCase, opts.matchCase );
		}
		if ( undefined !== opts.regex ) {
			await this.setToggle( this.useRegex, opts.regex );
		}
		await this.search( search );
		await this.replaceField.fill( replacement );
		await this.replaceButton.click();
	}

	async setToggle( toggle: Locator, on: boolean ) {
		if ( ( await toggle.isChecked() ) !== on ) {
			await toggle.click();
		}
		await ( on
			? expect( toggle ).toBeChecked()
			: expect( toggle ).not.toBeChecked() );
	}

	/** Assert the "N item(s) found." message (or no message for 0). */
	async expectFound( count: number ) {
		if ( 0 === count ) {
			await expect( this.notification ).toHaveCount( 0 );
		} else {
			await expect( this.notification ).toHaveText(
				`${ count } item(s) found.`
			);
		}
	}

	/** Assert the "N item(s) replaced successfully." message. */
	async expectReplaced( count: number ) {
		await expect( this.notification ).toHaveText(
			`${ count } item(s) replaced successfully.`
		);
	}
}
