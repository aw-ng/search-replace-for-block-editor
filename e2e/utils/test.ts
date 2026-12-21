import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';

import { SearchReplace } from './search-replace';
import { SettingsPage } from './settings-page';
import { Srfbe } from './srfbe';

type Fixtures = {
	searchReplace: SearchReplace;
	settingsPage: SettingsPage;
};

type WorkerFixtures = {
	srfbe: Srfbe;
};

/**
 * The suite's `test`: WordPress' Playwright fixtures (admin, editor,
 * requestUtils, pageUtils...) plus the plugin-specific `srfbe` client, the
 * `searchReplace` editor page object and the `settingsPage` page object.
 */
export const test = base.extend< Fixtures, WorkerFixtures >( {
	srfbe: [
		async ( { requestUtils }, use ) => {
			await use( new Srfbe( requestUtils ) );
		},
		{ scope: 'worker' },
	],
	searchReplace: async ( { page, admin, editor }, use ) => {
		await use( new SearchReplace( page, admin, editor ) );
	},
	settingsPage: async ( { page }, use ) => {
		await use( new SettingsPage( page ) );
	},
} );

export { expect };
