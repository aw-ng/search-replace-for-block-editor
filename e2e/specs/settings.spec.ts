import { SETTING_KEYS } from '../utils/srfbe';
import {
	MORE_PLUGINS_PATH,
	NONCE_NAME,
	SAVE_BUTTON_NAME,
	SETTINGS_PATH,
} from '../utils/settings-page';
import { expect, test } from '../utils/test';

/**
 * Admin settings page (Admin service, Admin\Form & Admin\Options).
 */
test.describe( 'Settings page', () => {
	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
	} );

	test( 'is reachable from the admin menu, with a "More Plugins" sub-menu', async ( {
		page,
	} ) => {
		await page.goto( '/wp-admin/' );

		const menu = page.locator( '#adminmenu a.menu-top', {
			hasText: 'Search & Replace for Block Editor',
		} );
		await expect( menu ).toBeVisible();
		await expect( menu ).toHaveAttribute(
			'href',
			/page=search-replace-for-block-editor$/
		);
		await expect(
			page.locator(
				'#toplevel_page_search-replace-for-block-editor .wp-menu-image'
			)
		).toBeVisible();

		await menu.click();
		await expect( page ).toHaveURL(
			/admin\.php\?page=search-replace-for-block-editor$/
		);
		await expect(
			page.getByRole( 'heading', {
				level: 1,
				name: 'Search & Replace for Block Editor',
			} )
		).toBeVisible();

		const submenu = page.locator(
			'#toplevel_page_search-replace-for-block-editor a',
			{ hasText: 'More Plugins' }
		);
		await expect( submenu ).toHaveAttribute(
			'href',
			/page=search-replace-for-block-editor-more-plugins$/
		);
	} );

	test( 'renders every setting, all off on a fresh install', async ( {
		settingsPage,
		page,
	} ) => {
		await settingsPage.goto();

		await expect(
			page
				.getByText( 'Search and replace text within the Block Editor.' )
				.first()
		).toBeVisible();

		for ( const heading of [
			'Toggle Options',
			'Other Options',
			'Actions',
		] ) {
			await expect(
				settingsPage.form.locator( '.badasswp-form-group-heading', {
					hasText: heading,
				} )
			).toBeVisible();
		}

		const labels: Record< string, string > = {
			case_matching: 'Case Matching',
			regex_matching: 'Regex Matching',
			save_post: 'Save Post',
			close_modal: 'Close Modal',
			use_shortcut: 'Use Shortcut',
		};
		const summaries = [
			'Enable Case Matching toggle by default.',
			'Enable Regex Matching toggle by default.',
			'Perform save after search & replace is completed.',
			'Close modal after search & replace is completed.',
			'Enable Shortcut (CMD + F).',
		];
		for ( const key of SETTING_KEYS ) {
			await expect(
				settingsPage.form.locator( 'label', { hasText: labels[ key ] } )
			).toBeVisible();
			await expect( settingsPage.checkbox( key ) ).not.toBeChecked();
		}
		for ( const summary of summaries ) {
			await expect(
				settingsPage.form.getByText( summary )
			).toBeVisible();
		}

		await expect(
			settingsPage.form
				.locator( 'input' )
				.filter( { hasNot: page.locator( '[type=hidden]' ) } )
		).toHaveCount( 7 );
		await expect( settingsPage.saveButton ).toHaveText( 'Save Changes' );
		await expect( settingsPage.notice ).toHaveCount( 0 );
	} );

	test( 'saves every setting and shows a confirmation notice', async ( {
		settingsPage,
		srfbe,
		page,
	} ) => {
		await settingsPage.configure( {
			case_matching: true,
			regex_matching: false,
			save_post: true,
			close_modal: false,
			use_shortcut: true,
		} );

		expect( await srfbe.getOptions() ).toEqual( {
			case_matching: 'on',
			regex_matching: '',
			save_post: 'on',
			close_modal: '',
			use_shortcut: 'on',
		} );

		// Persisted in the UI after a fresh load, without the notice.
		await page.goto( SETTINGS_PATH );
		await expect( settingsPage.notice ).toHaveCount( 0 );
		await expect( settingsPage.checkbox( 'case_matching' ) ).toBeChecked();
		await expect(
			settingsPage.checkbox( 'regex_matching' )
		).not.toBeChecked();
		await expect( settingsPage.checkbox( 'save_post' ) ).toBeChecked();
		await expect(
			settingsPage.checkbox( 'close_modal' )
		).not.toBeChecked();
		await expect( settingsPage.checkbox( 'use_shortcut' ) ).toBeChecked();
	} );

	test( 'can switch every checkbox on and back off', async ( {
		settingsPage,
		srfbe,
	} ) => {
		const all = ( on: boolean ) =>
			Object.fromEntries( SETTING_KEYS.map( ( k ) => [ k, on ] ) );

		await settingsPage.configure( all( true ) );
		expect( await srfbe.getOptions() ).toEqual(
			Object.fromEntries( SETTING_KEYS.map( ( k ) => [ k, 'on' ] ) )
		);

		await settingsPage.configure( all( false ) );
		expect( await srfbe.getOptions() ).toEqual(
			Object.fromEntries( SETTING_KEYS.map( ( k ) => [ k, '' ] ) )
		);
	} );

	test( 'saving an untouched form stores every setting as off', async ( {
		settingsPage,
		srfbe,
	} ) => {
		expect( await srfbe.getOptions() ).toBeNull();
		await settingsPage.goto();
		await settingsPage.save();
		expect( await srfbe.getOptions() ).toEqual(
			Object.fromEntries( SETTING_KEYS.map( ( k ) => [ k, '' ] ) )
		);
	} );

	test( 'only stores known settings and sanitises their values', async ( {
		settingsPage,
		page,
		srfbe,
	} ) => {
		await settingsPage.goto();
		const nonce = await page
			.locator( `input[name="${ NONCE_NAME }"]` )
			.inputValue();

		await page.request.post( SETTINGS_PATH, {
			form: {
				case_matching: '<b>on</b><script>alert(1)</script>',
				use_shortcut: 'on',
				unknown_setting: 'nope',
				[ SAVE_BUTTON_NAME ]: '',
				[ NONCE_NAME ]: nonce,
			},
		} );

		const options = await srfbe.getOptions();
		expect( Object.keys( options ?? {} ).sort() ).toEqual(
			[ ...SETTING_KEYS ].sort()
		);
		expect( options?.case_matching ).toBe( 'on' );
		expect( options?.use_shortcut ).toBe( 'on' );
		expect( options?.regex_matching ).toBe( '' );
	} );

	test( 'ignores submissions without a valid nonce', async ( {
		page,
		srfbe,
	} ) => {
		await srfbe.setSettings( { use_shortcut: true } );
		const before = await srfbe.getOptions();

		const response = await page.request.post( SETTINGS_PATH, {
			form: {
				case_matching: 'on',
				regex_matching: 'on',
				[ SAVE_BUTTON_NAME ]: '',
				[ NONCE_NAME ]: 'not-a-valid-nonce',
			},
		} );
		expect( response.ok() ).toBe( true );
		expect( await srfbe.getOptions() ).toEqual( before );
		expect( await response.text() ).not.toContain( 'Settings Saved.' );
	} );

	test( 'ignores submissions without the save button', async ( {
		page,
		settingsPage,
		srfbe,
	} ) => {
		await settingsPage.goto();
		const nonce = await page
			.locator( `input[name="${ NONCE_NAME }"]` )
			.inputValue();

		await page.request.post( SETTINGS_PATH, {
			form: { case_matching: 'on', [ NONCE_NAME ]: nonce },
		} );

		expect( await srfbe.getOptions() ).toBeNull();
	} );

	test( 'ignores submissions without a nonce', async ( { page, srfbe } ) => {
		await page.request.post( SETTINGS_PATH, {
			form: { case_matching: 'on', [ SAVE_BUTTON_NAME ]: '' },
		} );
		expect( await srfbe.getOptions() ).toBeNull();
	} );

	test( 'the form posts back to the settings page with a nonce', async ( {
		settingsPage,
		page,
	} ) => {
		await settingsPage.goto();
		await expect( settingsPage.form ).toHaveAttribute( 'method', 'POST' );
		await expect( settingsPage.form ).toHaveAttribute(
			'action',
			/admin\.php\?page=search-replace-for-block-editor/
		);
		await expect(
			page.locator( `input[name="${ NONCE_NAME }"]` )
		).toHaveValue( /^[a-f0-9]{10}$/ );
		await expect(
			page.locator( 'input[name="_wp_http_referer"]' )
		).toHaveCount( 1 );
	} );

	test( 'loads the plugin stylesheet on its own pages only', async ( {
		page,
		settingsPage,
	} ) => {
		const link = page.locator( 'link#search-replace-for-block-editor-css' );

		await settingsPage.goto();
		await expect( link ).toHaveAttribute(
			'href',
			/search-replace-for-block-editor\/.*styles\.css\?ver=/
		);

		await page.goto( MORE_PLUGINS_PATH );
		await expect( link ).toHaveCount( 1 );

		for ( const path of [
			'/wp-admin/',
			'/wp-admin/edit.php',
			'/wp-admin/options-general.php',
		] ) {
			await page.goto( path );
			await expect( link, path ).toHaveCount( 0 );
		}
	} );

	test( 'renders the "More Plugins" page', async ( { page } ) => {
		await page.goto( MORE_PLUGINS_PATH );

		await expect(
			page.getByRole( 'heading', { level: 1, name: 'More Plugins' } )
		).toBeVisible();
		await expect(
			page.getByText( 'Check out some other amazing plugin of ours...' )
		).toBeVisible();
		expect(
			await page.locator( 'ul.pluginate li.pluginate-list-item' ).count()
		).toBeGreaterThan( 0 );

		// Each entry has an action button with the plugin slug.
		const first = page
			.locator( 'ul.pluginate li.pluginate-list-item' )
			.first();
		await expect( first.locator( 'a[data-slug]' ) ).toHaveAttribute(
			'data-slug',
			/^[a-z0-9-]+$/
		);
		await expect( first.locator( 'a[data-slug]' ) ).toHaveText(
			/Install Plugin|Activate|Installed/
		);
	} );
} );
