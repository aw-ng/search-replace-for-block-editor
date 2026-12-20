import { expect, type Browser, type Page } from '@playwright/test';

import { MORE_PLUGINS_PATH, SETTINGS_PATH } from '../utils/settings-page';
import { test } from '../utils/test';

const PASSWORD = 'srfbe-e2e-password';

/** Log a user into a brand-new browser context (no admin session). */
async function loginAs(
	browser: Browser,
	baseURL: string,
	username: string
): Promise< Page > {
	const context = await browser.newContext( {
		baseURL,
		storageState: { cookies: [], origins: [] },
	} );
	const page = await context.newPage();
	await page.goto( '/wp-login.php' );
	await expect( page.locator( '#loginform' ) ).toBeVisible();
	await page.locator( '#user_login' ).fill( username );
	await page.locator( '#user_pass' ).fill( PASSWORD );
	await Promise.all( [
		page.waitForURL( /\/wp-admin\//, { timeout: 45_000 } ),
		page.locator( '#wp-submit' ).click(),
	] );
	return page;
}

/**
 * Capabilities: only administrators (manage_options) can manage the plugin,
 * but every user who can edit posts gets the tool in the editor.
 */
test.describe( 'Access control', () => {
	const users = [
		{ username: 'srfbe_editor', role: 'editor' },
		{ username: 'srfbe_author', role: 'author' },
		{ username: 'srfbe_contributor', role: 'contributor' },
		{ username: 'srfbe_subscriber', role: 'subscriber' },
	];

	test.beforeAll( async ( { requestUtils, srfbe } ) => {
		await requestUtils.deleteAllUsers();
		for ( const { username, role } of users ) {
			await requestUtils.createUser( {
				username,
				email: `${ username }@example.com`,
				password: PASSWORD,
				roles: [ role ],
			} );
		}
		await srfbe.resetSite();
	} );

	test.afterAll( async ( { requestUtils, srfbe } ) => {
		await srfbe.resetSite();
		await requestUtils.deleteAllUsers();
	} );

	for ( const { username, role } of users ) {
		test( `${ role }s cannot see or open the plugin pages`, async ( {
			browser,
			baseURL,
		} ) => {
			const page = await loginAs( browser, baseURL!, username );

			await page.goto( '/wp-admin/profile.php' );
			await expect(
				page.locator( '#toplevel_page_search-replace-for-block-editor' )
			).toHaveCount( 0 );

			for ( const url of [ SETTINGS_PATH, MORE_PLUGINS_PATH ] ) {
				const response = await page.goto( url );
				expect( response?.status() ).toBe( 403 );
				await expect(
					page.getByText(
						'Sorry, you are not allowed to access this page.'
					)
				).toBeVisible();
			}

			await page.context().close();
		} );
	}

	test( 'non-admins cannot change the settings by posting the form', async ( {
		browser,
		baseURL,
		srfbe,
		settingsPage,
		page: adminPage,
	} ) => {
		// An admin nonce is useless for another user, and the user has no form of their own.
		await settingsPage.goto();
		const nonce = await adminPage
			.locator(
				'input[name="search_replace_for_block_editor_settings_nonce"]'
			)
			.inputValue();

		const page = await loginAs( browser, baseURL!, 'srfbe_editor' );
		await page.request.post( SETTINGS_PATH, {
			form: {
				case_matching: 'on',
				search_replace_for_block_editor_save_settings: '',
				search_replace_for_block_editor_settings_nonce: nonce,
			},
		} );
		await page.context().close();

		expect( await srfbe.getOptions() ).toBeNull();
	} );

	for ( const { username, role } of users.filter(
		( u ) => u.role !== 'subscriber'
	) ) {
		test( `${ role }s can search & replace in their own posts`, async ( {
			browser,
			baseURL,
		} ) => {
			const page = await loginAs( browser, baseURL!, username );

			await page.goto( '/wp-admin/post-new.php' );
			await page.waitForFunction(
				() =>
					window?.wp?.data
						?.select( 'core/editor' )
						?.getCurrentPostId()
			);
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/preferences' )
					.set( 'core/edit-post', 'welcomeGuide', false );
				const block = window.wp.blocks.createBlock( 'core/paragraph', {
					content: 'Role test role test.',
				} );
				window.wp.data
					.dispatch( 'core/block-editor' )
					.resetBlocks( [ block ] );
			} );

			const header = page
				.locator( '#search-replace' )
				.getByRole( 'button', { name: 'Search & Replace' } );
			await expect( header ).toBeVisible();
			await header.click();

			const modal = page.getByRole( 'dialog', {
				name: 'Search & Replace',
			} );
			await modal
				.getByRole( 'textbox', { name: 'Search', exact: true } )
				.fill( 'test' );
			await expect(
				modal.locator( '#search-replace-modal__notification' )
			).toHaveText( '2 item(s) found.' );
			await modal
				.getByRole( 'textbox', { name: 'Replace', exact: true } )
				.fill( 'pass' );
			await modal
				.getByRole( 'button', { name: 'Replace', exact: true } )
				.click();
			await expect(
				modal.locator( '#search-replace-modal__notification' )
			).toHaveText( '2 item(s) replaced successfully.' );

			const content = await page.evaluate( () =>
				window.wp.data
					.select( 'core/block-editor' )
					.getBlocks()[ 0 ]
					.attributes.content.toString()
			);
			expect( content ).toBe( 'Role pass role pass.' );

			await page.context().close();
		} );
	}

	test( "the admin's settings apply to every user", async ( {
		browser,
		baseURL,
		srfbe,
	} ) => {
		await srfbe.setSettings( {
			case_matching: true,
			regex_matching: true,
		} );
		const page = await loginAs( browser, baseURL!, 'srfbe_author' );

		await page.goto( '/wp-admin/post-new.php' );
		await page.waitForFunction( () => ( window as any ).srfbe );
		expect(
			await page.evaluate( () => ( window as any ).srfbe )
		).toMatchObject( {
			isCaseMatchingEnabled: 'on',
			isRegexMatchingEnabled: 'on',
		} );

		await page.context().close();
		await srfbe.setOptions( null );
	} );
} );
