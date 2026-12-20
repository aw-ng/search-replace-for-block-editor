import { heading, paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Public developer hooks. JS hooks are registered by the helper mu-plugin in
 * an inline script printed before the plugin's script; each test switches one
 * scenario on (see `mu-plugins/srfbe-e2e-helper.php`).
 */
test.describe( 'Developer hooks', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
	} );

	test.afterAll( async ( { srfbe } ) => {
		await srfbe.setHooks( [] );
	} );

	async function openWith(
		srfbe: any,
		searchReplace: any,
		blocks = [ paragraph( 'Lorem ipsum.' ) ]
	) {
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( blocks );
	}

	test( 'search-replace-for-block-editor.afterSearchReplace fires for searches and replacements', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await openWith( srfbe, searchReplace, [ paragraph( 'cat Cat cat' ) ] );

		await searchReplace.open();
		await searchReplace.search( 'cat' );
		await searchReplace.expectFound( 3 );
		await searchReplace.replaceField.fill( 'dog' );
		await searchReplace.replaceButton.click();
		await searchReplace.expectReplaced( 3 );

		const { events } = await searchReplace.recorded();
		const searches = events.filter( ( e ) => ! e.status );
		const replacements = events.filter( ( e ) => e.status );

		expect( searches.at( -1 ) ).toMatchObject( {
			searchInput: 'cat',
			status: false,
			isCaseSensitive: false,
			isRegexExpression: false,
			hasSrfbe: true,
		} );
		expect( searches.at( -1 ).pattern.flags ).toBe( 'gi' );

		expect( replacements ).toHaveLength( 1 );
		expect( replacements[ 0 ] ).toMatchObject( {
			searchInput: 'cat',
			replaceInput: 'dog',
			status: true,
			hasSrfbe: true,
		} );
	} );

	test( 'search-replace-for-block-editor.afterSearchReplace does not fire for an empty search', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await openWith( srfbe, searchReplace );
		await searchReplace.open();
		await searchReplace.replaceButton.click();

		expect( ( await searchReplace.recorded() ).events ).toEqual( [] );
	} );

	test( 'search-replace-for-block-editor.excludedPostTypes hides the tool for a post type', async ( {
		srfbe,
		searchReplace,
		page,
	} ) => {
		await srfbe.setHooks( [ 'exclude_post' ] );

		const post = await srfbe.createPost();
		await searchReplace.admin.editPost( post.id );
		await page.waitForFunction( () => ( window as any ).srfbeE2E );
		await page.waitForTimeout( 1_500 );
		await expect( searchReplace.root ).toHaveCount( 0 );

		// Pages are not excluded.
		const pageItem = await srfbe.createPost( {}, 'pages' );
		await searchReplace.edit( pageItem.id );
	} );

	test( 'search-replace-for-block-editor.allowedBlocks limits the searched blocks', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await srfbe.setHooks( [ 'allowed_blocks_paragraph_only' ] );
		await openWith( srfbe, searchReplace, [
			heading( 'TOKEN heading' ),
			paragraph( 'TOKEN paragraph' ),
		] );

		await searchReplace.replace( 'TOKEN', 'DONE' );
		await searchReplace.expectReplaced( 1 );
		expect( await searchReplace.contents() ).toEqual( [
			'TOKEN heading',
			'DONE paragraph',
		] );
	} );

	test( 'search-replace-for-block-editor.allowedBlocks also controls the block toolbar button', async ( {
		srfbe,
		searchReplace,
		editor,
		page,
	} ) => {
		const button = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Edit', exact: true } );
		const blocks = [
			{
				name: 'core/buttons',
				innerBlocks: [
					{ name: 'core/button', attributes: { text: 'Buy now' } },
				],
			},
		];

		// Without the filter, a Button block (not a "text" block) has no button.
		await openWith( srfbe, searchReplace, blocks );
		await editor.canvas.getByText( 'Buy now' ).click();
		await editor.showBlockToolbar();
		await expect(
			page.getByRole( 'toolbar', { name: 'Block tools' } )
		).toBeVisible();
		await expect( button ).toHaveCount( 0 );

		// Allowed through the filter, it gets one.
		await srfbe.setHooks( [ 'button_block_support' ] );
		await openWith( srfbe, searchReplace, blocks );
		await editor.canvas.getByText( 'Buy now' ).click();
		await editor.showBlockToolbar();
		await expect( button ).toBeVisible();
	} );

	test( 'allowedBlocks + replaceBlockAttribute add support for another block (Button text)', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await srfbe.setHooks( [ 'button_block_support' ] );
		await openWith( srfbe, searchReplace, [
			{
				name: 'core/buttons',
				innerBlocks: [
					{ name: 'core/button', attributes: { text: 'Buy TOKEN' } },
				],
			},
			paragraph( 'TOKEN' ),
		] );

		await searchReplace.replace( 'TOKEN', 'now' );
		await searchReplace.expectReplaced( 2 );

		const blocks = ( await searchReplace.getBlocks() ) as any[];
		expect( blocks[ 0 ].innerBlocks[ 0 ].attributes.text ).toBe(
			'Buy now'
		);
		expect( blocks[ 1 ].attributes.content ).toBe( 'now' );
	} );

	test( 'search-replace-for-block-editor.caseSensitive forces case-sensitive searches', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await srfbe.setHooks( [ 'case_sensitive' ] );
		await openWith( srfbe, searchReplace, [
			paragraph( 'Word word WORD' ),
		] );

		await searchReplace.open();
		await expect( searchReplace.matchCase ).not.toBeChecked();
		await searchReplace.search( 'word' );
		await searchReplace.expectFound( 1 );

		const { patterns } = await searchReplace.recorded();
		expect( patterns.at( -1 )?.flags ).toBe( 'g' );
	} );

	test( 'search-replace-for-block-editor.keyboardShortcut changes the shortcut', async ( {
		srfbe,
		searchReplace,
		pageUtils,
		editor,
		page,
	} ) => {
		await srfbe.setHooks( [ 'shortcut_shift' ] );
		await openWith( srfbe, searchReplace );
		await editor.canvas.getByText( 'Lorem ipsum.' ).click();

		await pageUtils.pressKeys( 'primary+f' );
		await page.waitForTimeout( 500 );
		await expect( searchReplace.modal ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'primaryShift+f' );
		await expect( searchReplace.modal ).toBeVisible();
	} );

	test( 'search-replace-for-block-editor.regexPattern customises the search pattern', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await srfbe.setHooks( [ 'regex_whole_word' ] );
		await openWith( srfbe, searchReplace, [
			paragraph( 'cat catalog concat cat.' ),
		] );

		await searchReplace.replace( 'cat', 'dog' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'dog catalog concat dog.',
		] );
	} );

	test( 'search-replace-for-block-editor.regexPattern receives the default pattern', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await openWith( srfbe, searchReplace );
		await searchReplace.open();
		await searchReplace.search( 'a.b' );

		const { patterns } = await searchReplace.recorded();
		// Escaped input wrapped in the "not inside an HTML tag" guards.
		expect( patterns.at( -1 ) ).toEqual( {
			source: '(?<!<[^>]*)a\\.b(?<![^>]*<)',
			flags: 'gi',
		} );

		await searchReplace.setToggle( searchReplace.useRegex, true );
		await searchReplace.setToggle( searchReplace.matchCase, true );
		expect( ( await searchReplace.recorded() ).patterns.at( -1 ) ).toEqual(
			{
				source: '(?<!<[^>]*)a.b(?<![^>]*<)',
				flags: 'g',
			}
		);
	} );

	test( 'search-replace-for-block-editor.handleAttributeReplacement can veto a replacement', async ( {
		srfbe,
		searchReplace,
	} ) => {
		await srfbe.setHooks( [ 'protect_headings' ] );
		await openWith( srfbe, searchReplace, [
			heading( 'TOKEN heading' ),
			paragraph( 'TOKEN paragraph' ),
		] );

		await searchReplace.replace( 'TOKEN', 'DONE' );
		expect( await searchReplace.contents() ).toEqual( [
			'TOKEN heading',
			'DONE paragraph',
		] );
	} );

	test( 'srfbe_form_fields adds fields to the settings page', async ( {
		srfbe,
		settingsPage,
	} ) => {
		await srfbe.setHooks( [ 'form_fields' ] );
		await settingsPage.goto();

		await expect(
			settingsPage.form.locator( '.badasswp-form-group-heading', {
				hasText: 'E2E Options',
			} )
		).toBeVisible();
		await expect(
			settingsPage.form.locator( 'label', {
				hasText: 'E2E Custom Field',
			} )
		).toBeVisible();
		await expect(
			settingsPage.form.getByText( 'Added through srfbe_form_fields.' )
		).toBeVisible();
		await expect( settingsPage.checkbox( 'srfbe_e2e_flag' ) ).toBeVisible();

		// The built-in fields are still there.
		await expect( settingsPage.checkbox( 'case_matching' ) ).toBeVisible();
	} );

	test( 'srfbe_form_fields: values of added fields are saved', async ( {
		srfbe,
		settingsPage,
	} ) => {
		test.fail(
			true,
			'Known bug: Admin::register_options_init() saves Options::get_fields() only, so fields added through ' +
				'srfbe_form_fields are rendered but never saved. Remove once fixed.'
		);

		await srfbe.setHooks( [ 'form_fields' ] );
		await settingsPage.goto();
		await settingsPage.checkbox( 'srfbe_e2e_flag' ).check();
		await settingsPage.save();

		expect( ( await srfbe.getOptions() )?.srfbe_e2e_flag ).toBe( 'on' );
		await expect( settingsPage.checkbox( 'srfbe_e2e_flag' ) ).toBeChecked();
	} );
} );
