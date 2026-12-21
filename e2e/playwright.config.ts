import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

/**
 * Playwright config for the Search & Replace for Block Editor e2e suite.
 *
 * The suite runs against the wp-env instance defined in `./.wp-env.json`
 * (http://localhost:5470 by default). Start it with `yarn env:start`.
 */
const STORAGE_STATE_PATH =
	process.env.STORAGE_STATE_PATH ??
	path.join( __dirname, 'artifacts/storage-states/admin.json' );

// Shared with @wordpress/e2e-test-utils-playwright's fixtures.
process.env.WP_BASE_URL ??= 'http://localhost:5470';
process.env.STORAGE_STATE_PATH = STORAGE_STATE_PATH;

export default defineConfig( {
	testDir: './specs',
	outputDir: './artifacts/test-results',
	globalSetup: require.resolve( './global-setup' ),

	// Specs share one WordPress install and one plugin option
	// (`search_replace_for_block_editor`), so they must run one at a time.
	fullyParallel: false,
	workers: 1,

	forbidOnly: !! process.env.CI,
	retries: process.env.CI ? 1 : 0,
	timeout: 60_000,
	expect: { timeout: 10_000 },
	reporter: process.env.CI
		? [
				[ 'list' ],
				[ 'github' ],
				[ 'html', { outputFolder: 'artifacts/report', open: 'never' } ],
		  ]
		: [
				[ 'list' ],
				[ 'html', { outputFolder: 'artifacts/report', open: 'never' } ],
		  ],

	use: {
		baseURL: process.env.WP_BASE_URL,
		storageState: STORAGE_STATE_PATH,
		headless: true,
		viewport: { width: 1440, height: 900 },
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure',
		actionTimeout: 15_000,
		navigationTimeout: 30_000,
	},

	projects: [
		{
			name: 'chromium',
			use: {
				...devices[ 'Desktop Chrome' ],
				viewport: { width: 1440, height: 900 },
			},
		},
	],
} );
