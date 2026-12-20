import { expect, test } from '../utils/test';

/**
 * What each saved setting does in the editor (the localized `srfbe` values
 * read by `src/core/app.tsx`). Settings are saved through the real settings
 * page here, so the whole path settings page → option → editor is covered.
 */
test.describe( 'Settings in the editor', () => {
	let postId: number;

	test.beforeEach( async ( { srfbe } ) => {
		await srfbe.resetSite();
		postId = (
			await srfbe.createPost( {
				title: 'Options',
				content:
					'<!-- wp:paragraph -->\n<p>Apple apple APPLE.</p>\n<!-- /wp:paragraph -->',
			} )
		).id;
	} );

	test( 'the editor receives every saved setting', async ( {
		settingsPage,
		searchReplace,
	} ) => {
		await settingsPage.configure( {
			case_matching: true,
			regex_matching: true,
			save_post: true,
			close_modal: true,
			use_shortcut: true,
		} );
		await searchReplace.edit( postId );
		expect( await searchReplace.globals() ).toMatchObject( {
			isCaseMatchingEnabled: 'on',
			isRegexMatchingEnabled: 'on',
			isSavePostEnabled: 'on',
			isCloseModalEnabled: 'on',
			isShortcutEnabled: 'on',
		} );

		await settingsPage.configure( {
			case_matching: false,
			regex_matching: false,
			save_post: false,
			close_modal: false,
			use_shortcut: false,
		} );
		await searchReplace.edit( postId );
		expect( await searchReplace.globals() ).toMatchObject( {
			isCaseMatchingEnabled: '',
			isRegexMatchingEnabled: '',
			isSavePostEnabled: '',
			isCloseModalEnabled: '',
			isShortcutEnabled: '',
		} );
	} );

	test.describe( 'Case Matching', () => {
		test( 'on: "Match case" starts switched on and searches are case-sensitive', async ( {
			settingsPage,
			searchReplace,
		} ) => {
			await settingsPage.configure( { case_matching: true } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await expect( searchReplace.matchCase ).toBeChecked();
			await searchReplace.search( 'apple' );
			await searchReplace.expectFound( 1 );

			// Still a default only: the user can switch it off.
			await searchReplace.setToggle( searchReplace.matchCase, false );
			await searchReplace.expectFound( 3 );
		} );

		test( 'off: "Match case" starts switched off', async ( {
			settingsPage,
			searchReplace,
		} ) => {
			await settingsPage.configure( { case_matching: false } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await expect( searchReplace.matchCase ).not.toBeChecked();
			await searchReplace.search( 'apple' );
			await searchReplace.expectFound( 3 );
		} );
	} );

	test.describe( 'Regex Matching', () => {
		test( 'on: "Use regular expression" starts switched on and patterns are honoured', async ( {
			settingsPage,
			searchReplace,
		} ) => {
			await settingsPage.configure( { regex_matching: true } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await expect( searchReplace.useRegex ).toBeChecked();
			await searchReplace.search( 'a\\w+e' );
			await searchReplace.expectFound( 3 );

			await searchReplace.setToggle( searchReplace.useRegex, false );
			await searchReplace.expectFound( 0 );
		} );

		test( 'off: "Use regular expression" starts switched off', async ( {
			settingsPage,
			searchReplace,
		} ) => {
			await settingsPage.configure( { regex_matching: false } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await expect( searchReplace.useRegex ).not.toBeChecked();
			await searchReplace.search( 'a\\w+e' );
			await searchReplace.expectFound( 0 );
		} );
	} );

	test.describe( 'Save Post', () => {
		test( 'on: the post is saved right after replacing', async ( {
			settingsPage,
			searchReplace,
			srfbe,
			page,
		} ) => {
			await settingsPage.configure( { save_post: true } );
			await searchReplace.edit( postId );

			await searchReplace.replace( 'apple', 'pear' );
			await searchReplace.expectReplaced( 3 );

			await expect
				.poll( () =>
					srfbe.savedContent( postId ).then( ( p ) => p.content )
				)
				.toContain( 'pear pear pear.' );
			await expect.poll( () => searchReplace.isDirty() ).toBe( false );
			await expect(
				page
					.locator( '.components-snackbar' )
					.filter( { hasText: /Draft saved|Post updated|Saved/ } )
			).toBeVisible();
		} );

		test( 'on: searching alone never saves', async ( {
			settingsPage,
			searchReplace,
			srfbe,
			page,
		} ) => {
			await settingsPage.configure( { save_post: true } );
			await searchReplace.edit( postId );
			const savedRequests: string[] = [];
			page.on( 'request', ( r ) => {
				if (
					r.method() === 'POST' &&
					r.url().includes( `/wp/v2/posts/${ postId }` )
				) {
					savedRequests.push( r.url() );
				}
			} );

			await searchReplace.open();
			await searchReplace.search( 'apple' );
			await searchReplace.expectFound( 3 );
			await page.waitForTimeout( 1_000 );

			expect( savedRequests ).toEqual( [] );
			expect( ( await srfbe.savedContent( postId ) ).content ).toContain(
				'Apple apple APPLE.'
			);
		} );

		test( 'off: the post is left unsaved after replacing', async ( {
			settingsPage,
			searchReplace,
			srfbe,
		} ) => {
			await settingsPage.configure( { save_post: false } );
			await searchReplace.edit( postId );

			await searchReplace.replace( 'apple', 'pear' );
			await searchReplace.expectReplaced( 3 );

			expect( await searchReplace.isDirty() ).toBe( true );
			expect( ( await srfbe.savedContent( postId ) ).content ).toContain(
				'Apple apple APPLE.'
			);
		} );

		test( 'on: a published post is updated', async ( {
			settingsPage,
			searchReplace,
			srfbe,
			page,
		} ) => {
			const published = await srfbe.createPost( {
				status: 'publish',
				content:
					'<!-- wp:paragraph -->\n<p>Live old text.</p>\n<!-- /wp:paragraph -->',
			} );
			await settingsPage.configure( { save_post: true } );
			await searchReplace.edit( published.id );

			await searchReplace.replace( 'old', 'new' );
			await searchReplace.expectReplaced( 1 );
			await expect
				.poll( () =>
					srfbe
						.savedContent( published.id )
						.then( ( p ) => p.content )
				)
				.toContain( 'Live new text.' );

			await page.goto( published.link );
			await expect( page.getByText( 'Live new text.' ) ).toBeVisible();
		} );
	} );

	test.describe( 'Close Modal', () => {
		test( 'on: the modal closes after replacing and a notice reports the count', async ( {
			settingsPage,
			searchReplace,
			page,
		} ) => {
			await settingsPage.configure( { close_modal: true } );
			await searchReplace.edit( postId );

			await searchReplace.replace( 'apple', 'pear' );
			await expect( searchReplace.modal ).toHaveCount( 0 );

			const notice = searchReplace.replacedNotice;
			await expect( notice ).toContainText(
				'3 item(s) replaced successfully.'
			);
			expect( await searchReplace.contents() ).toEqual( [
				'pear pear pear.',
			] );
		} );

		test( 'on: the notice is replaced, not stacked, on a second replacement', async ( {
			settingsPage,
			searchReplace,
			page,
		} ) => {
			await settingsPage.configure( { close_modal: true } );
			await searchReplace.edit( postId );

			await searchReplace.replace( 'apple', 'pear' );
			await expect( searchReplace.modal ).toHaveCount( 0 );
			await searchReplace.replace( 'pear', 'plum' );
			await expect( searchReplace.modal ).toHaveCount( 0 );

			await expect( searchReplace.replacedNotice ).toHaveCount( 1 );
		} );

		test( 'on: searching alone keeps the modal open', async ( {
			settingsPage,
			searchReplace,
			page,
		} ) => {
			await settingsPage.configure( { close_modal: true } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await searchReplace.search( 'apple' );
			await searchReplace.expectFound( 3 );
			await page.waitForTimeout( 500 );
			await expect( searchReplace.modal ).toBeVisible();
		} );

		test( 'on: an empty search keeps the modal open', async ( {
			settingsPage,
			searchReplace,
		} ) => {
			await settingsPage.configure( { close_modal: true } );
			await searchReplace.edit( postId );

			await searchReplace.open();
			await searchReplace.replaceButton.click();
			await expect( searchReplace.modal ).toBeVisible();
		} );

		test( 'off: the modal stays open with the result inside', async ( {
			settingsPage,
			searchReplace,
			page,
		} ) => {
			await settingsPage.configure( { close_modal: false } );
			await searchReplace.edit( postId );

			await searchReplace.replace( 'apple', 'pear' );
			await searchReplace.expectReplaced( 3 );
			await expect( searchReplace.modal ).toBeVisible();
			await expect( searchReplace.replacedNotice ).toHaveCount( 0 );
		} );
	} );

	test( 'Save Post + Close Modal together: saved, closed and notified', async ( {
		settingsPage,
		searchReplace,
		srfbe,
		page,
	} ) => {
		await settingsPage.configure( { save_post: true, close_modal: true } );
		await searchReplace.edit( postId );

		await searchReplace.replace( 'apple', 'pear' );
		await expect( searchReplace.modal ).toHaveCount( 0 );
		await expect( searchReplace.replacedNotice ).toContainText(
			'3 item(s) replaced successfully.'
		);
		await expect
			.poll( () =>
				srfbe.savedContent( postId ).then( ( p ) => p.content )
			)
			.toContain( 'pear pear pear.' );
	} );

	test( 'settings saved after the editor was opened apply on the next load', async ( {
		searchReplace,
		page,
		browser,
		baseURL,
	} ) => {
		await searchReplace.edit( postId );
		await searchReplace.open();
		await expect( searchReplace.matchCase ).not.toBeChecked();

		const context = await browser.newContext( {
			baseURL,
			storageState: process.env.STORAGE_STATE_PATH,
		} );
		const other = await context.newPage();
		await other.goto(
			'/wp-admin/admin.php?page=search-replace-for-block-editor'
		);
		await other.locator( 'input[name="case_matching"]' ).check();
		await other
			.locator(
				'button[name="search_replace_for_block_editor_save_settings"]'
			)
			.click();
		await expect( other.locator( '.badasswp-form-notice' ) ).toContainText(
			'Settings Saved.'
		);
		await context.close();

		// Unchanged until reload…
		await expect( searchReplace.matchCase ).not.toBeChecked();

		await page.reload();
		await searchReplace.waitForApp();
		await searchReplace.open();
		await expect( searchReplace.matchCase ).toBeChecked();
	} );

	test( 'a fresh install (no option) behaves like everything off except the shortcut', async ( {
		searchReplace,
		srfbe,
		pageUtils,
		editor,
	} ) => {
		expect( await srfbe.getOptions() ).toBeNull();
		await searchReplace.edit( postId );

		await editor.canvas.getByText( 'Apple apple APPLE.' ).click();
		await pageUtils.pressKeys( 'primary+f' );
		await expect( searchReplace.modal ).toBeVisible();
		await expect( searchReplace.matchCase ).not.toBeChecked();
		await expect( searchReplace.useRegex ).not.toBeChecked();

		await searchReplace.replace( 'apple', 'pear' );
		await searchReplace.expectReplaced( 3 );
		await expect( searchReplace.modal ).toBeVisible();
		expect( await searchReplace.isDirty() ).toBe( true );
	} );
} );
