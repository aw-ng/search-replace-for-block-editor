import { expect, type Locator, type Page } from '@playwright/test';

import { SETTING_KEYS, type SettingKey } from './srfbe';

export const SETTINGS_SLUG = 'search-replace-for-block-editor';
export const SETTINGS_PATH = `/wp-admin/admin.php?page=${ SETTINGS_SLUG }`;
export const MORE_PLUGINS_PATH = `/wp-admin/admin.php?page=${ SETTINGS_SLUG }-more-plugins`;

export const SAVE_BUTTON_NAME = 'search_replace_for_block_editor_save_settings';
export const NONCE_NAME = 'search_replace_for_block_editor_settings_nonce';

/**
 * Page object for the "Search & Replace for Block Editor" settings screen
 * (wp-admin/admin.php?page=search-replace-for-block-editor).
 */
export class SettingsPage {
	readonly form: Locator;
	readonly saveButton: Locator;
	readonly notice: Locator;

	constructor( public readonly page: Page ) {
		this.form = page.locator( 'form.badasswp-form' );
		this.saveButton = this.form.locator(
			`button[name="${ SAVE_BUTTON_NAME }"]`
		);
		this.notice = this.form.locator( '.badasswp-form-notice' );
	}

	checkbox( name: SettingKey | string ): Locator {
		return this.form.locator( `input[type="checkbox"][name="${ name }"]` );
	}

	async goto() {
		await this.page.goto( SETTINGS_PATH );
		await expect( this.form ).toBeVisible();
	}

	async save() {
		await Promise.all( [
			this.page.waitForResponse(
				( r ) =>
					r.request().method() === 'POST' &&
					r.url().includes( SETTINGS_SLUG )
			),
			this.saveButton.click(),
		] );
		await expect( this.notice ).toContainText( 'Settings Saved.' );
	}

	/** Set the given checkboxes (others are left as they are) and save. */
	async configure( settings: Partial< Record< SettingKey, boolean > > ) {
		await this.goto();
		for ( const name of SETTING_KEYS ) {
			if ( undefined !== settings[ name ] ) {
				await this.checkbox( name ).setChecked( settings[ name ]! );
			}
		}
		await this.save();
	}
}
