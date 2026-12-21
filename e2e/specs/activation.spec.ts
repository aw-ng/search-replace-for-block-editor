import { SETTINGS_PATH } from '../utils/settings-page';
import { PLUGIN_SLUG } from '../utils/srfbe';
import { expect, test } from '../utils/test';

const PLUGIN = PLUGIN_SLUG;
const PLUGIN_DIR = 'search-replace-for-block-editor';

/**
 * Activation/deactivation: nothing is left behind in the editor or the admin
 * while deactivated, and settings survive a deactivate/activate cycle.
 */
test.describe( 'Activation', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin( PLUGIN );
	} );

	test( 'is listed and active on the Plugins screen', async ( { page } ) => {
		await page.goto( '/wp-admin/plugins.php' );
		const row = page.locator( `tr[data-slug="${ PLUGIN_DIR }"]` );
		await expect( row ).toHaveClass( /active/ );
		await expect( row.locator( '.plugin-title strong' ) ).toHaveText(
			'Search and Replace for Block Editor'
		);
	} );

	test( 'while deactivated, the editor and the admin have no trace of it', async ( {
		requestUtils,
		srfbe,
		admin,
		page,
	} ) => {
		await requestUtils.deactivatePlugin( PLUGIN );

		const post = await srfbe.createPost();
		await admin.editPost( post.id );
		await page.locator( 'iframe[name="editor-canvas"]' ).waitFor();
		await page.waitForTimeout( 1_000 );

		await expect( page.locator( '#search-replace' ) ).toHaveCount( 0 );
		expect(
			await page.evaluate( () => typeof ( window as any ).srfbe )
		).toBe( 'undefined' );

		await page.goto( '/wp-admin/' );
		await expect(
			page.locator( '#toplevel_page_search-replace-for-block-editor' )
		).toHaveCount( 0 );

		const response = await page.goto( SETTINGS_PATH );
		// Unregistered admin page: 403 (older WP) or 404.
		expect( [ 403, 404 ] ).toContain( response?.status() );
	} );

	test( 'settings are kept across deactivation and re-activation', async ( {
		requestUtils,
		srfbe,
		settingsPage,
	} ) => {
		await settingsPage.configure( {
			case_matching: true,
			close_modal: true,
			use_shortcut: false,
		} );
		const saved = await srfbe.getOptions();

		await requestUtils.deactivatePlugin( PLUGIN );
		await requestUtils.activatePlugin( PLUGIN );

		expect( await srfbe.getOptions() ).toEqual( saved );
		await settingsPage.goto();
		await expect( settingsPage.checkbox( 'case_matching' ) ).toBeChecked();
		await expect( settingsPage.checkbox( 'close_modal' ) ).toBeChecked();
		await expect(
			settingsPage.checkbox( 'use_shortcut' )
		).not.toBeChecked();
	} );

	test( 'the tool comes back after re-activation', async ( {
		requestUtils,
		srfbe,
		searchReplace,
	} ) => {
		await requestUtils.deactivatePlugin( PLUGIN );
		await requestUtils.activatePlugin( PLUGIN );

		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
		await searchReplace.open();
	} );
} );
