# End-to-end tests: Search & Replace for Block Editor

Browser tests for the plugin, written with
[Playwright](https://playwright.dev) and
[`@wordpress/e2e-test-utils-playwright`](https://www.npmjs.com/package/@wordpress/e2e-test-utils-playwright).
They run against a throwaway WordPress started by
[`@wordpress/env`](https://www.npmjs.com/package/@wordpress/env).

The Jest and PHPUnit tests in `/tests` mock things. These tests don't. They
use the real block editor: real blocks, the real modal, real keyboard
shortcuts, real saves through the REST API and the real settings form. Checks
are made on the editor's block attributes, the saved post content, the front
end and what the user sees.

> The older Playwright test in `tests/e2e/` (run by the root `yarn test:e2e`)
> is separate from this suite.

## Requirements

- Docker
- Node 20+ and Yarn 1
- The plugin's Composer dependencies (`composer install`) and editor build
  (`yarn install && yarn build`), both run in the plugin root. Without
  `vendor/` the plugin doesn't boot, and without `dist/` nothing shows up in
  the editor. `bin/setup-env.sh` reports both when the environment starts.

## Running

```bash
# From the plugin root, once (and again after changing src/):
composer install
yarn install && yarn build

# From this folder:
cd e2e
yarn install
npx playwright install chromium
yarn env:start      # WordPress at http://localhost:5470 (admin / password)

yarn test           # headless run
yarn test:headed    # watch it in a browser
yarn test:ui        # Playwright UI mode
yarn report         # open the last HTML report

yarn env:stop       # stop the containers (yarn env:destroy to wipe them)
```

From the plugin root, `yarn e2e:setup`, `yarn e2e:start`, `yarn e2e` and
`yarn e2e:stop` do the same.

The first `yarn env:start` clones WordPress core and can take several minutes.

On GitHub, the suite runs from the **SearchAndReplace E2E** workflow
([`.github/workflows/e2e.yml`](../.github/workflows/e2e.yml)). Start it by hand
(Actions → Run workflow), or call it from another workflow with
`uses: ./.github/workflows/e2e.yml`. The HTML report, traces and videos are
uploaded as the `e2e-report` artifact.

To run against another WordPress install, set `WP_BASE_URL`, `WP_USERNAME`
and `WP_PASSWORD`. That site must also load
[`mu-plugins/srfbe-e2e-helper.php`](mu-plugins/srfbe-e2e-helper.php) (see
below). **Never use a real site.** The suite deletes all posts and pages, and
it creates and deletes users.

## What is covered

| Spec | Area |
| --- | --- |
| [`editor-integration.spec.ts`](specs/editor-integration.spec.ts) | The header button (mounted once, tooltip, no JS errors), the localized `srfbe` object, posts, pages, custom post types and new auto-drafts. The script isn't loaded on the front end or on other admin screens, and the app isn't mounted in the site editor. |
| [`modal.spec.ts`](specs/modal.spec.ts) | Controls and defaults, focus on open, closing with Done, ×, Escape or a click outside, fields reset when reopened, toggles kept when reopened, keyboard navigation. |
| [`search.spec.ts`](specs/search.spec.ts) | Live counts across blocks, case-insensitive by default, "Match case", phrases, partial words, regex characters taken literally, regex mode (classes, anchors, alternation, lookbehind), invalid-regex fallback, Unicode and emoji. Text inside HTML tags and attributes is never matched, the post title isn't searched, and searching never changes the post. |
| [`replace.spec.ts`](specs/replace.spec.ts) | Replace in every block with the reported count, re-search after replacing, case and regex modes, `$1`/`$&` inserted as typed, empty replacement, replacement containing the search term, Unicode, formatting and links kept, no-ops (empty search, no match), the title left alone, the post left dirty, publish and front end, Undo/Redo, many blocks at once. |
| [`blocks.spec.ts`](specs/blocks.spec.ts) | Paragraph, heading (h1–h6), list and nested list items, quote and citation, pullquote value and citation, details summary and content, code, preformatted, verse, classic block. Table head, body and foot cells and caption: structure kept, cell data never matched, the table still renders. Inner blocks of group, columns, media & text and cover at any depth. Blocks outside the "text" category (button, image, custom HTML, shortcode) are left alone. |
| [`selection.spec.ts`](specs/selection.spec.ts) | Text selected in the canvas pre-fills the search (double-click or a range). No selection gives an empty search. Selecting text inside the modal is ignored. |
| [`shortcut-and-toolbar.spec.ts`](specs/shortcut-and-toolbar.spec.ts) | Primary+F on a fresh install, with "Use Shortcut" on and off, from the canvas or the top bar, blocking the browser's find, listed in the Keyboard shortcuts help. The block toolbar button appears on text blocks (and not on others), opens the modal on macOS and on Windows/Linux, and does nothing when the shortcut is off. |
| [`settings.spec.ts`](specs/settings.spec.ts) | Admin menu and sub-menu, fresh-install defaults, saving and keeping every setting, turning them all on and off, saving an untouched form, only known keys stored and sanitised, missing or invalid nonce and missing save button, the form's action and nonce, the stylesheet loaded on the plugin's pages only, the "More Plugins" page. |
| [`options-behaviour.spec.ts`](specs/options-behaviour.spec.ts) | Each setting saved through the settings page, then checked in the editor. Case Matching and Regex Matching set the toggles' starting state. Save Post saves after a replace (never after a search) and updates published posts. Close Modal closes the modal and shows one snackbar with the count. Both settings together, settings applied on the next editor load, and fresh-install behaviour. |
| [`access-control.spec.ts`](specs/access-control.spec.ts) | Editors, authors, contributors and subscribers can't open the plugin pages or post the settings form. Editors, authors and contributors can use the tool in the editor, with the admin's settings. |
| [`developer-hooks.spec.ts`](specs/developer-hooks.spec.ts) | JS hooks: `afterSearchReplace`, `excludedPostTypes`, `allowedBlocks` (blocks searched and toolbar button), `allowedBlocks` with `replaceBlockAttribute` (support for a new block), `caseSensitive`, `keyboardShortcut`, `regexPattern` (custom pattern and the default one), `handleAttributeReplacement`. PHP hook: `srfbe_form_fields`. |
| [`i18n.spec.ts`](specs/i18n.spec.ts) | The settings page (PHP `.mo`) and the editor UI (JS `.json`) in German (`de_DE`). |
| [`activation.spec.ts`](specs/activation.spec.ts) | Shown as active on the Plugins screen. Nothing left in the editor or admin while deactivated. Settings kept through deactivate and reactivate. The tool works again after reactivation. |

### Known bugs (`test.fail`)

Some tests describe how the plugin should behave where it has a bug today.
They are marked `test.fail( true, '<reason>' )`, and Playwright reports them as
passing **as long as they fail**. Once a bug is fixed, the test starts passing
and Playwright flags it. At that point, remove the `test.fail` line.

| Test | Bug |
| --- | --- |
| search › HTML entities › does not match the inside of an entity | The search runs on the rich-text HTML, so `amp` matches inside `&amp;`. |
| search › HTML entities › finds "<" and ">" typed as text | `<` is stored as `&lt;`, so searching for `<` finds nothing. |
| replace › replaces an ampersand without breaking the entity | Replacing `&` with `and` in `Tom &amp; Jerry` gives `Tom andamp; Jerry`. |
| replace › inserts HTML typed in the Replace field as text | The replacement goes into the HTML unescaped, so `<em>x</em>` turns into italics. |
| toolbar › is added to the toolbar of every other text block | The `blocks.registerBlockType` filter calls `getAllowedBlocks()` while blocks are still registering, so it only sees the text blocks registered so far. Only `core/paragraph`, registered first, gets the button. |
| toolbar › opens the modal (Windows/Linux) | `getShortcutEvent()` sets both `ctrlKey` and `metaKey`, which doesn't match the Ctrl shortcut. |
| developer hooks › srfbe_form_fields: values of added fields are saved | `register_options_init()` saves `Options::get_fields()` only, so fields added by the filter are shown but never saved. |

## How it is put together

```
e2e/
├── .wp-env.json             # Separate WordPress (port 5470) with the plugin and the helper mu-plugin
├── bin/setup-env.sh         # afterStart: theme, permalinks, build/vendor checks
├── mu-plugins/
│   └── srfbe-e2e-helper.php # Test-only REST API, JS hook scenarios, the `srfbe_book` CPT
├── utils/
│   ├── srfbe.ts             # `Srfbe` REST client, block builders
│   ├── search-replace.ts    # Page object for the editor UI (header button, modal, blocks)
│   ├── settings-page.ts     # Page object for the settings screen
│   └── test.ts              # `test` with the `srfbe`, `searchReplace` and `settingsPage` fixtures
├── specs/                   # The tests
├── global-setup.ts          # Logs in once, activates the plugin, resets the site
└── playwright.config.ts
```

**The helper mu-plugin** (`srfbe-e2e/v1`, admins only) does five things:

- Reads, writes and deletes the plugin option. Deleting it gives a true
  "fresh install", which matters because the shortcut is on when no option has
  been saved yet.
- Sets the current user's locale.
- Registers a custom post type.
- Prints an inline script just before the plugin's script. That script
  registers the JS developer-hook scenarios a test switches on. It also always
  records what the plugin passes to `afterSearchReplace` and the final
  `regexPattern`, in `window.srfbeE2E`.
- Turns on the `srfbe_form_fields` PHP scenario.

It is mapped into the e2e environment only. Keep it out of the plugin build:
`e2e/` is in `.deployignore`.

**Setting up content.** Most specs open an empty draft and then set its blocks
with `wp.blocks.createBlock()` (`searchReplace.setBlocks()`). This always
produces valid blocks, with no hand-written block markup to go stale between
WordPress releases.

**State.** Every spec resets the site in `beforeEach` (`srfbe.resetSite()`):
no plugin option, no hook scenarios, default locale, no posts, pages or books.
All specs share one WordPress install, so they run with one worker.

**Platforms.** The block toolbar button builds its own keyboard event, and
that event depends on `navigator.platform`. Those tests fake macOS or Windows
so the results are the same on every machine.
