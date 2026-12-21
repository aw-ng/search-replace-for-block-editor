import { paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * The "Search & Replace" modal (`src/core/app.tsx`): layout, focus, the ways
 * to close it and what it keeps or resets between openings.
 */
test.describe( 'Modal', () => {
	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [
			paragraph( 'Lorem ipsum dolor sit amet, lorem ipsum.' ),
		] );
	} );

	test( 'renders every control with fresh-install defaults', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();

		await expect(
			searchReplace.modal.getByRole( 'heading', {
				name: 'Search & Replace',
			} )
		).toBeVisible();

		await expect( searchReplace.searchField ).toBeVisible();
		await expect( searchReplace.searchField ).toHaveValue( '' );
		await expect( searchReplace.searchField ).toHaveAttribute(
			'placeholder',
			'Lorem ipsum...'
		);

		await expect( searchReplace.replaceField ).toBeVisible();
		await expect( searchReplace.replaceField ).toHaveValue( '' );

		await expect( searchReplace.matchCase ).not.toBeChecked();
		await expect( searchReplace.useRegex ).not.toBeChecked();

		await expect( searchReplace.replaceButton ).toBeVisible();
		await expect( searchReplace.doneButton ).toBeVisible();
		await expect( searchReplace.closeButton ).toBeVisible();

		// No result message until something is searched.
		await expect( searchReplace.notification ).toHaveCount( 0 );
	} );

	test( 'focuses the Search field when it opens', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();
		await expect( searchReplace.searchField ).toBeFocused();
	} );

	test( 'closes with the "Done" button', async ( { searchReplace } ) => {
		await searchReplace.open();
		await searchReplace.doneButton.click();
		await expect( searchReplace.modal ).toHaveCount( 0 );
	} );

	test( 'closes with the "Close" (×) button', async ( { searchReplace } ) => {
		await searchReplace.open();
		await searchReplace.closeButton.click();
		await expect( searchReplace.modal ).toHaveCount( 0 );
	} );

	test( 'closes with the Escape key', async ( { searchReplace, page } ) => {
		await searchReplace.open();
		await page.keyboard.press( 'Escape' );
		await expect( searchReplace.modal ).toHaveCount( 0 );
	} );

	test( 'closes when clicking outside of it', async ( {
		searchReplace,
		page,
	} ) => {
		await searchReplace.open();
		await page.mouse.click( 5, 450 );
		await expect( searchReplace.modal ).toHaveCount( 0 );
	} );

	test( 'closing does not change the content', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();
		await searchReplace.search( 'lorem' );
		await searchReplace.replaceField.fill( 'XXX' );
		await searchReplace.close();

		expect( await searchReplace.contents() ).toEqual( [
			'Lorem ipsum dolor sit amet, lorem ipsum.',
		] );
	} );

	test( 'resets the fields and the result when re-opened without a text selection', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();
		await searchReplace.search( 'lorem' );
		await searchReplace.replaceField.fill( 'XXX' );
		await searchReplace.expectFound( 2 );
		await searchReplace.close();

		await searchReplace.open();
		await expect( searchReplace.searchField ).toHaveValue( '' );
		await expect( searchReplace.replaceField ).toHaveValue( '' );
		await expect( searchReplace.notification ).toHaveCount( 0 );
	} );

	test( 'keeps the toggles as the user left them when re-opened', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();
		await searchReplace.setToggle( searchReplace.matchCase, true );
		await searchReplace.setToggle( searchReplace.useRegex, true );
		await searchReplace.close();

		await searchReplace.open();
		await expect( searchReplace.matchCase ).toBeChecked();
		await expect( searchReplace.useRegex ).toBeChecked();
	} );

	test( 'the toggles can be switched on and off', async ( {
		searchReplace,
	} ) => {
		await searchReplace.open();

		for ( const toggle of [
			searchReplace.matchCase,
			searchReplace.useRegex,
		] ) {
			await searchReplace.setToggle( toggle, true );
			await searchReplace.setToggle( toggle, false );
		}
	} );

	test( 'is keyboard accessible: Tab moves through the controls', async ( {
		searchReplace,
		page,
	} ) => {
		await searchReplace.open();
		await expect( searchReplace.searchField ).toBeFocused();

		await page.keyboard.press( 'Tab' );
		await expect( searchReplace.replaceField ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( searchReplace.matchCase ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( searchReplace.useRegex ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( searchReplace.replaceButton ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( searchReplace.doneButton ).toBeFocused();

		// Space toggles a focused switch.
		await searchReplace.matchCase.focus();
		await page.keyboard.press( 'Space' );
		await expect( searchReplace.matchCase ).toBeChecked();
	} );
} );
