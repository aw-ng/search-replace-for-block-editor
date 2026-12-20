import { heading, paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Replacing ("Replace" button): what is replaced, the result message, the
 * editor state afterwards (dirty, undo, save) and the content on the front end.
 */
test.describe( 'Replace', () => {
	let postId: number;

	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		postId = ( await srfbe.createPost() ).id;
		await searchReplace.edit( postId );
	} );

	test( 'replaces every match in every text block and reports the count', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			heading( 'Lorem heading' ),
			paragraph( 'Lorem ipsum dolor sit amet, lorem ipsum.' ),
			paragraph( 'No match here.' ),
		] );

		await searchReplace.replace( 'lorem', 'Hello' );
		await searchReplace.expectReplaced( 3 );

		expect( await searchReplace.contents() ).toEqual( [
			'Hello heading',
			'Hello ipsum dolor sit amet, Hello ipsum.',
			'No match here.',
		] );

		// The canvas shows the new text.
		await expect(
			searchReplace.editor.canvas.getByText(
				'Hello ipsum dolor sit amet, Hello ipsum.'
			)
		).toBeVisible();

		// The modal stays open with the search kept (close_modal is off by default).
		await expect( searchReplace.modal ).toBeVisible();
		await expect( searchReplace.searchField ).toHaveValue( 'lorem' );
	} );

	test( 'a new search after replacing finds nothing left', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'red red red' ) ] );

		await searchReplace.replace( 'red', 'blue' );
		await searchReplace.expectReplaced( 3 );

		await searchReplace.search( 'blue' );
		await searchReplace.expectFound( 3 );
		await searchReplace.search( 'red' );
		await searchReplace.expectFound( 0 );
	} );

	test( 'clicking "Replace" again does nothing more once everything is replaced', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'red red' ) ] );

		await searchReplace.replace( 'red', 'blue' );
		await searchReplace.expectReplaced( 2 );

		await searchReplace.replaceButton.click();
		await expect( searchReplace.notification ).toHaveCount( 0 );
		expect( await searchReplace.contents() ).toEqual( [ 'blue blue' ] );
	} );

	test( 'respects "Match case"', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [ paragraph( 'Apple apple APPLE' ) ] );

		await searchReplace.replace( 'apple', 'pear', { matchCase: true } );
		await searchReplace.expectReplaced( 1 );
		expect( await searchReplace.contents() ).toEqual( [
			'Apple pear APPLE',
		] );
	} );

	test( 'replaces case-insensitively by default, with the replacement as typed', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'Apple apple APPLE' ) ] );

		await searchReplace.replace( 'apple', 'pear' );
		await searchReplace.expectReplaced( 3 );
		expect( await searchReplace.contents() ).toEqual( [
			'pear pear pear',
		] );
	} );

	test( 'replaces regular expression matches', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Order 123 shipped on 2024-05-06.' ),
		] );

		await searchReplace.replace( '\\d+', '#', { regex: true } );
		await searchReplace.expectReplaced( 4 );
		expect( await searchReplace.contents() ).toEqual( [
			'Order # shipped on #-#-#.',
		] );
	} );

	test( 'inserts the replacement literally ("$1", "$&" are not expanded)', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'john@example.com and jane@example.com' ),
		] );

		await searchReplace.replace( '(\\w+)@example\\.com', '$1 [$&]', {
			regex: true,
		} );
		await searchReplace.expectReplaced( 2 );
		await expect(
			searchReplace.editor.canvas.getByText( '$1 [$&] and $1 [$&]' )
		).toBeVisible();
	} );

	test( 'treats special characters in the search literally when regex is off', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Costs $9.99 (approx.) or 9x99' ),
		] );

		await searchReplace.replace( '$9.99 (approx.)', '€10' );
		await searchReplace.expectReplaced( 1 );
		expect( await searchReplace.contents() ).toEqual( [
			'Costs €10 or 9x99',
		] );
	} );

	test( 'an empty replacement deletes the matches', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Remove the very very word.' ),
		] );

		await searchReplace.replace( 'very ', '' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'Remove the word.',
		] );
	} );

	test( 'a replacement containing the search term is applied once', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'cat and cat' ) ] );

		await searchReplace.replace( 'cat', 'cats' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [ 'cats and cats' ] );
	} );

	test( 'replaces non-Latin and emoji text', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [ paragraph( 'Привет 🚀 мир 🚀' ) ] );

		await searchReplace.replace( '🚀', '✨' );
		await searchReplace.expectReplaced( 2 );
		await searchReplace.replace( 'Привет', 'Hello' );
		await searchReplace.expectReplaced( 1 );
		expect( await searchReplace.contents() ).toEqual( [
			'Hello ✨ мир ✨',
		] );
	} );

	test( 'keeps formatting and links intact', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [
			paragraph(
				'Visit <a href="https://example.com/lorem">lorem site</a> for <strong>lorem</strong> facts.'
			),
		] );

		await searchReplace.replace( 'lorem', 'ipsum' );
		await searchReplace.expectReplaced( 2 );
		expect( await searchReplace.contents() ).toEqual( [
			'Visit <a href="https://example.com/lorem">ipsum site</a> for <strong>ipsum</strong> facts.',
		] );
	} );

	test( 'does nothing when the Search field is empty', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'Untouched.' ) ] );

		await searchReplace.open();
		await searchReplace.replaceField.fill( 'XXX' );
		await searchReplace.replaceButton.click();

		await expect( searchReplace.notification ).toHaveCount( 0 );
		expect( await searchReplace.contents() ).toEqual( [ 'Untouched.' ] );
	} );

	test( 'does nothing when nothing matches', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [ paragraph( 'Untouched.' ) ] );

		await searchReplace.replace( 'absent', 'XXX' );
		await expect( searchReplace.notification ).toHaveCount( 0 );
		expect( await searchReplace.contents() ).toEqual( [ 'Untouched.' ] );
	} );

	test( 'does not change the post title', async ( {
		srfbe,
		searchReplace,
		page,
	} ) => {
		const post = await srfbe.createPost( { title: 'Lorem title' } );
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [ paragraph( 'Lorem body' ) ] );

		await searchReplace.replace( 'Lorem', 'Ipsum' );
		await searchReplace.expectReplaced( 1 );

		expect(
			await page.evaluate( () =>
				window.wp.data
					.select( 'core/editor' )
					.getEditedPostAttribute( 'title' )
			)
		).toBe( 'Lorem title' );
	} );

	test( 'leaves the post unsaved (dirty) until the user saves it', async ( {
		srfbe,
		searchReplace,
	} ) => {
		const post = await srfbe.createPost( {
			content:
				'<!-- wp:paragraph -->\n<p>Lorem ipsum.</p>\n<!-- /wp:paragraph -->',
		} );
		await searchReplace.edit( post.id );
		expect( await searchReplace.isDirty() ).toBe( false );

		await searchReplace.replace( 'Lorem', 'Hello' );
		await searchReplace.expectReplaced( 1 );

		expect( await searchReplace.isDirty() ).toBe( true );
		expect( ( await srfbe.savedContent( post.id ) ).content ).toContain(
			'Lorem ipsum.'
		);
	} );

	test( 'the replaced content is saved and published', async ( {
		srfbe,
		searchReplace,
		editor,
		page,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'Lorem ipsum dolor.' ) ] );
		await searchReplace.replace( 'ipsum', 'REPLACED' );
		await searchReplace.expectReplaced( 1 );
		await searchReplace.close();

		await editor.publishPost();

		expect( ( await srfbe.savedContent( postId ) ).content ).toContain(
			'Lorem REPLACED dolor.'
		);

		await page.goto( `/?p=${ postId }` );
		await expect(
			page.locator( '.entry-content, .wp-block-post-content' ).first()
		).toContainText( 'Lorem REPLACED dolor.' );
	} );

	test( 'can be undone with the editor "Undo"', async ( {
		searchReplace,
		page,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'Original text.' ) ] );

		await searchReplace.replace( 'Original', 'Changed' );
		await searchReplace.expectReplaced( 1 );
		await searchReplace.close();
		expect( await searchReplace.contents() ).toEqual( [ 'Changed text.' ] );

		await page.getByRole( 'button', { name: 'Undo', exact: true } ).click();
		expect( await searchReplace.contents() ).toEqual( [
			'Original text.',
		] );

		await page.getByRole( 'button', { name: 'Redo', exact: true } ).click();
		expect( await searchReplace.contents() ).toEqual( [ 'Changed text.' ] );
	} );

	test( 'replaces in many blocks at once', async ( { searchReplace } ) => {
		const blocks = Array.from( { length: 30 }, ( _, i ) =>
			paragraph( `Block ${ i } says foo and foo.` )
		);
		await searchReplace.setBlocks( blocks );

		await searchReplace.replace( 'foo', 'bar' );
		await searchReplace.expectReplaced( 60 );

		const contents = await searchReplace.contents();
		expect( contents ).toHaveLength( 30 );
		expect(
			contents.every( ( c, i ) => c === `Block ${ i } says bar and bar.` )
		).toBe( true );
	} );

	test.describe( 'HTML in the text', () => {
		test( 'replaces an ampersand without breaking the entity', async ( {
			searchReplace,
		} ) => {
			test.fail(
				true,
				'Known bug: the replacement runs on the rich-text HTML, so "&" in "&amp;" is replaced and the ' +
					'paragraph shows "Tom andamp; Jerry". Remove once fixed.'
			);

			await searchReplace.setBlocks( [ paragraph( 'Tom &amp; Jerry' ) ] );
			await searchReplace.replace( '&', 'and' );
			await searchReplace.expectReplaced( 1 );
			expect( await searchReplace.contents() ).toEqual( [
				'Tom and Jerry',
			] );
		} );

		test( 'inserts HTML typed in the Replace field as text, not markup', async ( {
			searchReplace,
		} ) => {
			test.fail(
				true,
				'Known bug: the replacement is inserted into the rich-text HTML unescaped, so "<em>x</em>" ' +
					'becomes italic formatting instead of the literal text. Remove once fixed.'
			);

			await searchReplace.setBlocks( [
				paragraph( 'Use the TAG here.' ),
			] );
			await searchReplace.replace( 'TAG', '<em>x</em>' );
			await searchReplace.expectReplaced( 1 );
			expect( await searchReplace.contents() ).toEqual( [
				'Use the &lt;em&gt;x&lt;/em&gt; here.',
			] );
		} );
	} );
} );
