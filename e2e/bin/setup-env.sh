#!/usr/bin/env bash
#
# Runs after `wp-env start` for the e2e environment.
# Prepares a predictable WordPress install for the e2e suite.
#
set -e

wp() {
	npx wp-env run cli --env-cwd=/var/www/html wp "$@"
}

# Pin a bundled block theme so the editor (iframed canvas) is stable across WP releases.
wp theme activate twentytwentyfive

wp rewrite structure '/%postname%/' --hard
wp option update blogname "SRFBE E2E"
wp option update blogdescription "Search & Replace for Block Editor - e2e"

# The plugin only boots with its Composer autoloader and only renders in the
# editor with its webpack build: say so loudly instead of failing obscurely.
wp eval '
$dir = WP_PLUGIN_DIR . "/search-replace-for-block-editor";
echo "Composer autoloader: " . ( file_exists( "$dir/vendor/autoload.php" ) ? "yes" : "MISSING (run composer install in the plugin root)" ) . PHP_EOL;
echo "Editor build (dist/app.js): " . ( file_exists( "$dir/dist/app.js" ) ? "yes" : "MISSING (run yarn install && yarn build in the plugin root)" ) . PHP_EOL;
'
