import type { Page } from '@playwright/test';

import { heading, list, paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/** Make the editor believe it runs on macOS or Windows/Linux. */
async function emulatePlatform( page: Page, platform: 'MacIntel' | 'Win32' ) {
	await page.addInitScript( ( p ) => {
		Object.defineProperty( Navigator.prototype, 'platform', {
			get: () => p,
			configurable: true,
		} );
	}, platform );
}

/**
 * The keyboard shortcut (`src/core/shortcut.tsx`, CMD/Ctrl + F by default,
 * "Use Shortcut" setting) and the block toolbar button (`src/core/toolbar.tsx`).
 */
test.describe( 'Keyboard shortcut', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
	} );

	async function openEditor( srfbe: any, searchReplace: any ) {
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [ paragraph( 'Shortcut text.' ) ] );
	}

	test( 'Primary+F opens the modal on a fresh install (no setting saved)', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		editor,
	} ) => {
		await openEditor( srfbe, searchReplace );
		expect(
			( await searchReplace.globals() ).isShortcutEnabled
		).toBeNull();

		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toBeVisible();
		await expect( searchReplace.searchField ).toBeFocused();
	} );

	test( 'Primary+F works from outside the canvas too', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		page,
	} ) => {
		await openEditor( srfbe, searchReplace );

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.click( { position: { x: 600, y: 20 } } );
		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toBeVisible();
	} );

	test( 'Primary+F opens the modal when "Use Shortcut" is on', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		editor,
	} ) => {
		await srfbe.setSettings( { use_shortcut: true } );
		await openEditor( srfbe, searchReplace );
		expect( ( await searchReplace.globals() ).isShortcutEnabled ).toBe(
			'on'
		);

		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toBeVisible();
	} );

	test( 'Primary+F does nothing when "Use Shortcut" is off', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		editor,
		page,
	} ) => {
		await srfbe.setSettings( { use_shortcut: false } );
		await openEditor( srfbe, searchReplace );
		expect( ( await searchReplace.globals() ).isShortcutEnabled ).toBe(
			''
		);

		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'primary+f' );
		await page.waitForTimeout( 500 );
		await expect( searchReplace.modal ).toHaveCount( 0 );

		// The header button still works.
		await searchReplace.open();
	} );

	test( 'prevents the browser\'s own "Find in page"', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		editor,
		page,
	} ) => {
		await openEditor( srfbe, searchReplace );
		await page.evaluate( () => {
			( window as any ).__srfbePrevented = null;
			window.addEventListener( 'keydown', ( e ) => {
				if ( e.key.toLowerCase() === 'f' ) {
					( window as any ).__srfbePrevented = e.defaultPrevented;
				}
			} );
		} );

		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toBeVisible();
		await expect
			.poll( () =>
				page.evaluate( () => ( window as any ).__srfbePrevented )
			)
			.toBe( true );
	} );

	test( 'opening with the shortcut while the modal is open keeps it open', async ( {
		srfbe,
		searchReplace,
		pageUtils,
	} ) => {
		await openEditor( srfbe, searchReplace );
		await searchReplace.open();
		await searchReplace.search( 'text' );

		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toHaveCount( 1 );
	} );

	test( "is listed in the editor's keyboard shortcuts help", async ( {
		srfbe,
		searchReplace,
		pageUtils,
		page,
		editor,
	} ) => {
		await openEditor( srfbe, searchReplace );
		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'access+h' );

		const help = page.getByRole( 'dialog', { name: 'Keyboard shortcuts' } );
		await expect( help ).toBeVisible();
		const row = help.locator(
			'.editor-keyboard-shortcut-help-modal__shortcut',
			{ hasText: 'Search & Replace' }
		);
		await expect( row ).toBeVisible();
		await expect( row.locator( 'kbd' ).first() ).toBeVisible();
	} );

	test( 'is not listed when "Use Shortcut" is off', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		page,
		editor,
	} ) => {
		await srfbe.setSettings( { use_shortcut: false } );
		await openEditor( srfbe, searchReplace );
		await editor.canvas.getByText( 'Shortcut text.' ).click();
		await pageUtils.pressKeys( 'access+h' );

		const help = page.getByRole( 'dialog', { name: 'Keyboard shortcuts' } );
		await expect( help ).toBeVisible();
		await expect( help.getByText( 'Search & Replace' ) ).toHaveCount( 0 );
	} );
} );

test.describe( 'Block toolbar button', () => {
	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [
			paragraph( 'Toolbar paragraph.' ),
			heading( 'Toolbar heading' ),
			{
				name: 'core/buttons',
				innerBlocks: [
					{
						name: 'core/button',
						attributes: { text: 'Toolbar button' },
					},
				],
			},
		] );
	} );

	/** The plugin's button in the block toolbar (labelled "Edit" with a search icon). */
	const toolbarButton = ( page: Page ) =>
		page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit', exact: true } );

	test( 'is added to the toolbar of paragraphs', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas.getByText( 'Toolbar paragraph.' ).click();
		await editor.showBlockToolbar();
		await expect( toolbarButton( page ) ).toBeVisible();
	} );

	test( 'is added to the toolbar of every other text block', async ( {
		editor,
		page,
		searchReplace,
	} ) => {
		test.fail(
			true,
			'Known bug: the blocks.registerBlockType filter calls getAllowedBlocks() while blocks are still ' +
				'registering, so it only knows the text blocks registered so far: only core/paragraph (registered ' +
				'first) gets the button. Remove once fixed.'
		);

		await searchReplace.setBlocks( [
			heading( 'Toolbar heading' ),
			list( 'Toolbar list item' ),
			{ name: 'core/code', attributes: { content: 'Toolbar code' } },
			{ name: 'core/verse', attributes: { content: 'Toolbar verse' } },
		] );

		for ( const text of [
			'Toolbar heading',
			'Toolbar list item',
			'Toolbar code',
			'Toolbar verse',
		] ) {
			await editor.canvas.getByText( text ).click();
			await editor.showBlockToolbar();
			await expect( toolbarButton( page ), text ).toBeVisible( {
				timeout: 3_000,
			} );
		}
	} );

	test( 'is not added to blocks outside the "text" category', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas.getByText( 'Toolbar button' ).click();
		await editor.showBlockToolbar();
		await expect(
			page.getByRole( 'toolbar', { name: 'Block tools' } )
		).toBeVisible();
		await expect( toolbarButton( page ) ).toHaveCount( 0 );
	} );

	test( 'opens the modal (macOS)', async ( { browser, baseURL, srfbe } ) => {
		const context = await browser.newContext( {
			baseURL,
			storageState: process.env.STORAGE_STATE_PATH,
		} );
		const page = await context.newPage();
		await emulatePlatform( page, 'MacIntel' );

		const post = await srfbe.createPost( {
			content:
				'<!-- wp:paragraph -->\n<p>Toolbar paragraph.</p>\n<!-- /wp:paragraph -->',
		} );
		await openAndClickToolbar( page, post.id );
		await expect(
			page.getByRole( 'dialog', { name: 'Search & Replace' } )
		).toBeVisible();
		await context.close();
	} );

	test( 'opens the modal (Windows/Linux)', async ( {
		browser,
		baseURL,
		srfbe,
	} ) => {
		test.fail(
			true,
			'Known bug: getShortcutEvent() sets both ctrlKey and metaKey on non-Apple platforms, which does not ' +
				'match the "primary" (Ctrl) shortcut, so the toolbar button does nothing on Windows/Linux. Remove once fixed.'
		);

		const context = await browser.newContext( {
			baseURL,
			storageState: process.env.STORAGE_STATE_PATH,
		} );
		const page = await context.newPage();
		await emulatePlatform( page, 'Win32' );

		const post = await srfbe.createPost( {
			content:
				'<!-- wp:paragraph -->\n<p>Toolbar paragraph.</p>\n<!-- /wp:paragraph -->',
		} );
		await openAndClickToolbar( page, post.id );
		await expect(
			page.getByRole( 'dialog', { name: 'Search & Replace' } )
		).toBeVisible( { timeout: 3_000 } );
		await context.close();
	} );

	test( 'does nothing when "Use Shortcut" is off', async ( {
		browser,
		baseURL,
		srfbe,
	} ) => {
		await srfbe.setSettings( { use_shortcut: false } );
		const context = await browser.newContext( {
			baseURL,
			storageState: process.env.STORAGE_STATE_PATH,
		} );
		const page = await context.newPage();
		await emulatePlatform( page, 'MacIntel' );

		const post = await srfbe.createPost( {
			content:
				'<!-- wp:paragraph -->\n<p>Toolbar paragraph.</p>\n<!-- /wp:paragraph -->',
		} );
		await openAndClickToolbar( page, post.id );
		await page.waitForTimeout( 500 );
		await expect(
			page.getByRole( 'dialog', { name: 'Search & Replace' } )
		).toHaveCount( 0 );
		await context.close();
	} );

	/** Open a post in a raw page, select its paragraph and click the toolbar button. */
	async function openAndClickToolbar( page: Page, postId: number ) {
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await page.waitForFunction(
			() => window?.wp?.data?.select( 'core/editor' )?.getCurrentPostId()
		);
		await page.evaluate( () => {
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core/edit-post', 'welcomeGuide', false );
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core', 'fixedToolbar', false );
		} );
		await expect(
			page
				.locator( '#search-replace' )
				.getByRole( 'button', { name: 'Search & Replace' } )
		).toBeVisible();

		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		await canvas.getByText( 'Toolbar paragraph.' ).click();
		await page.keyboard.press( 'ArrowRight' );
		await page.mouse.move( 200, 300 );
		await page.mouse.move( 250, 350 );
		await toolbarButton( page ).click();
	}
} );
