import { paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Selecting text in the editor canvas pre-fills the Search field
 * (`handleSelection` listening to the iframe's `selectionchange`).
 */
test.describe( 'Text selection', () => {
	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [
			paragraph( 'The quick brown fox jumps over the lazy dog.' ),
			paragraph( 'Another quick paragraph.' ),
		] );
	} );

	test( 'a double-clicked word is used as the search', async ( {
		searchReplace,
		editor,
	} ) => {
		await editor.canvas
			.getByText( 'The quick brown fox' )
			.dblclick( { position: { x: 60, y: 10 } } );
		const selected = await editor.canvas
			.locator( 'body' )
			.evaluate( () => document.getSelection()?.toString() ?? '' );
		expect( selected.trim().length ).toBeGreaterThan( 0 );

		await searchReplace.open();
		await expect( searchReplace.searchField ).toHaveValue( selected );
		await expect( searchReplace.notification ).toContainText(
			'item(s) found.'
		);
	} );

	test( 'a selected phrase is used as the search and counted', async ( {
		searchReplace,
		editor,
	} ) => {
		const block = editor.canvas.getByText( 'The quick brown fox' );
		await block.click();

		// Select "quick" programmatically inside the iframe.
		await editor.canvas.locator( 'body' ).evaluate( () => {
			const p = Array.from( document.querySelectorAll( 'p' ) ).find(
				( el ) => el.textContent?.startsWith( 'The quick' )
			)!;
			const text = p.firstChild!;
			const range = document.createRange();
			range.setStart( text, 4 );
			range.setEnd( text, 9 );
			const selection = document.getSelection()!;
			selection.removeAllRanges();
			selection.addRange( range );
		} );

		await searchReplace.open();
		await expect( searchReplace.searchField ).toHaveValue( 'quick' );
		await searchReplace.expectFound( 2 );

		// And it can be replaced straight away.
		await searchReplace.replaceField.fill( 'slow' );
		await searchReplace.replaceButton.click();
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'The slow brown fox jumps over the lazy dog.',
			'Another slow paragraph.',
		] );
	} );

	test( 'opening without a selection starts with an empty search', async ( {
		searchReplace,
		editor,
	} ) => {
		// A caret, not a selection.
		await editor.canvas.getByText( 'Another quick paragraph.' ).click();

		await searchReplace.open();
		await expect( searchReplace.searchField ).toHaveValue( '' );
	} );

	test( 'selecting text inside the modal does not replace the search', async ( {
		searchReplace,
		page,
	} ) => {
		await searchReplace.open();
		await searchReplace.search( 'lazy' );
		await searchReplace.replaceField.fill( 'sleepy' );

		// Select the text of the Replace field.
		await searchReplace.replaceField.selectText();
		await page.waitForTimeout( 300 );

		await expect( searchReplace.searchField ).toHaveValue( 'lazy' );
		await searchReplace.expectFound( 1 );
	} );
} );
