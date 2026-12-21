import { paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Translations: PHP strings (load_plugin_textdomain) on the settings page and
 * JS strings (wp_set_script_translations) in the editor, using the German
 * files shipped in `languages/`.
 */
test.describe( 'Translations (de_DE)', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
		await srfbe.setLocale( 'de_DE' );
	} );

	test.afterEach( async ( { srfbe } ) => {
		await srfbe.setLocale( '' );
	} );

	test( 'the settings page is translated', async ( {
		settingsPage,
		page,
	} ) => {
		await settingsPage.goto();

		await expect(
			page.getByRole( 'heading', {
				level: 1,
				name: 'Suchen und Ersetzen im Block-Editor',
			} )
		).toBeVisible();
		await expect(
			settingsPage.form.locator( '.badasswp-form-group-heading', {
				hasText: 'Optionen umschalten',
			} )
		).toBeVisible();
		await expect(
			settingsPage.form.locator( 'label', {
				hasText: 'Groß-/Kleinschreibung',
			} )
		).toBeVisible();
		await expect( settingsPage.saveButton ).toHaveText(
			'Änderungen speichern'
		);

		await settingsPage.saveButton.click();
		await expect( settingsPage.notice ).toContainText(
			'Einstellungen gespeichert.'
		);
	} );

	test( 'the editor UI is translated', async ( {
		srfbe,
		searchReplace,
		page,
	} ) => {
		const post = await srfbe.createPost();
		await searchReplace.admin.editPost( post.id );
		await searchReplace.setBlocks( [ paragraph( 'Hallo Welt, hallo.' ) ] );

		const button = page
			.locator( '#search-replace' )
			.getByRole( 'button', { name: 'Suchen und Ersetzen' } );
		await expect( button ).toBeVisible();
		await button.click();

		const modal = page.getByRole( 'dialog', {
			name: 'Suchen und Ersetzen',
		} );
		await expect( modal ).toBeVisible();
		await expect(
			modal.getByLabel( 'Groß-/Kleinschreibung beachten' )
		).toBeVisible();
		await expect(
			modal.getByLabel( 'Regulären Ausdruck verwenden' )
		).toBeVisible();

		// Replace & check the translated result message.
		await modal.locator( 'input[type="text"]' ).nth( 0 ).fill( 'hallo' );
		await modal.locator( 'input[type="text"]' ).nth( 1 ).fill( 'Servus' );
		await modal
			.locator( '#search-replace-modal__button-group .is-primary' )
			.click();
		await expect(
			modal.locator( '#search-replace-modal__notification' )
		).toHaveText( '2 Element(e) erfolgreich ersetzt.' );
	} );
} );
