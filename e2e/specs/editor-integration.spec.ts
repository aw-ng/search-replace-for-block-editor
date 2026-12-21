import { paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Boot service + `src/index.tsx`: the script is loaded in the block editor
 * only, the app is mounted into the editor header, and it works for every
 * post type that uses the block editor.
 */
test.describe( 'Editor integration', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
	} );

	test( 'adds a single "Search & Replace" button to the editor header', async ( {
		srfbe,
		searchReplace,
		page,
	} ) => {
		const errors: string[] = [];
		page.on( 'pageerror', ( e ) => errors.push( e.message ) );

		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );

		// Mounted once, inside the header toolbar (`.editor-header__toolbar` since WP 6.6).
		await expect( searchReplace.root ).toHaveCount( 1 );
		await expect(
			page.locator( '.editor-header__toolbar #search-replace' )
		).toHaveCount( 1 );
		await expect( searchReplace.headerButton ).toHaveCount( 1 );

		// Tooltip.
		await searchReplace.headerButton.hover();
		await expect(
			page
				.getByRole( 'tooltip' )
				.filter( { hasText: 'Search & Replace' } )
		).toBeVisible();

		expect( errors ).toEqual( [] );
	} );

	test( 'opens the modal from the header button', async ( {
		srfbe,
		searchReplace,
	} ) => {
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );

		await expect( searchReplace.modal ).toHaveCount( 0 );
		await searchReplace.open();
		await expect( searchReplace.modal ).toHaveClass(
			/search-replace-modal/
		);
	} );

	test( 'localizes the plugin settings and the editor context to the script', async ( {
		srfbe,
		searchReplace,
	} ) => {
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );

		const globals = await searchReplace.globals();
		expect( globals.wpVersion ).toMatch( /^\d+\.\d+/ );
		expect( globals.postType ).toBe( 'post' );

		// Fresh install: no option saved yet.
		expect( globals ).toMatchObject( {
			isShortcutEnabled: null,
			isCaseMatchingEnabled: null,
			isRegexMatchingEnabled: null,
			isWordMatchingEnabled: null,
			isCloseModalEnabled: null,
			isSavePostEnabled: null,
		} );
	} );

	test( 'works in pages', async ( { srfbe, searchReplace } ) => {
		const page = await srfbe.createPost( {}, 'pages' );
		await searchReplace.edit( page.id );
		expect( ( await searchReplace.globals() ).postType ).toBe( 'page' );

		await searchReplace.setBlocks( [
			paragraph( 'A page about cats and more cats.' ),
		] );
		await searchReplace.replace( 'cats', 'dogs' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'A page about dogs and more dogs.',
		] );
	} );

	test( 'works in custom post types', async ( { srfbe, searchReplace } ) => {
		const book = await srfbe.createPost( {}, 'srfbe_book' );
		await searchReplace.edit( book.id );
		expect( ( await searchReplace.globals() ).postType ).toBe(
			'srfbe_book'
		);

		await searchReplace.setBlocks( [
			paragraph( 'Chapter one. Chapter two.' ),
		] );
		await searchReplace.replace( 'Chapter', 'Part' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'Part one. Part two.',
		] );
	} );

	test( 'works on a brand new (auto-draft) post', async ( {
		admin,
		searchReplace,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await searchReplace.waitForApp();

		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.fill( 'Hello title' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Typed hello and hello again.' );

		await searchReplace.open();
		await searchReplace.search( 'hello' );
		await searchReplace.expectFound( 2 );
	} );

	test( 'does not load on the front end or on other admin screens', async ( {
		srfbe,
		page,
	} ) => {
		const post = await srfbe.createPost( {
			status: 'publish',
			content: '<!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph -->',
		} );

		for ( const url of [
			post.link,
			'/wp-admin/',
			'/wp-admin/edit.php',
			'/wp-admin/options-general.php',
		] ) {
			await page.goto( url );
			await expect(
				page.locator(
					'script[src*="search-replace-for-block-editor/dist/app.js"]'
				),
				url
			).toHaveCount( 0 );
			expect(
				await page.evaluate( () => typeof ( window as any ).srfbe ),
				url
			).toBe( 'undefined' );
		}
	} );

	test( 'does not mount the app in the site editor (no post type)', async ( {
		admin,
		page,
	} ) => {
		await admin.visitSiteEditor( { canvas: 'edit' } );
		await page.locator( 'iframe[name="editor-canvas"]' ).waitFor();

		// The script is enqueued (enqueue_block_editor_assets) but bails out.
		await page.waitForFunction(
			() => typeof ( window as any ).srfbe === 'object'
		);
		expect(
			await page.evaluate( () => ( window as any ).srfbe.postType )
		).toBeFalsy();

		// Give the app time to (not) mount: it polls for the header for up to 10s.
		await page.waitForTimeout( 1_500 );
		await expect( page.locator( '#search-replace' ) ).toHaveCount( 0 );
	} );
} );
