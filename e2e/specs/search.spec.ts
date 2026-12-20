import { heading, list, paragraph } from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Searching (the live "N item(s) found." count): plain text, case
 * sensitivity, regular expressions, special characters and HTML safety.
 * Searching never changes the content.
 */
test.describe( 'Search', () => {
	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
	} );

	test( 'counts every match across all text blocks, live while typing', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			heading( 'Lorem heading' ),
			paragraph(
				'Lorem ipsum dolor sit amet, consectetur adipiscing ipsum elit.'
			),
			list( 'ipsum one', 'two' ),
		] );
		const before = await searchReplace.getBlocks();

		await searchReplace.open();
		await searchReplace.searchField.pressSequentially( 'ips' );
		await searchReplace.expectFound( 3 );
		await searchReplace.searchField.pressSequentially( 'um' );
		await searchReplace.expectFound( 3 );
		await searchReplace.search( 'lorem' );
		await searchReplace.expectFound( 2 );

		// Clearing the field hides the result.
		await searchReplace.search( '' );
		await searchReplace.expectFound( 0 );

		expect( await searchReplace.getBlocks() ).toEqual( before );
	} );

	test( 'shows no result message when nothing matches', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Nothing to see here.' ),
		] );
		await searchReplace.open();
		await searchReplace.search( 'absent' );
		await searchReplace.expectFound( 0 );
	} );

	test( 'is case-insensitive by default', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [ paragraph( 'Word word WORD wOrD' ) ] );
		await searchReplace.open();
		await searchReplace.search( 'word' );
		await searchReplace.expectFound( 4 );
	} );

	test( '"Match case" makes the search case-sensitive and updates the count immediately', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [ paragraph( 'Word word WORD wOrD' ) ] );
		await searchReplace.open();
		await searchReplace.search( 'Word' );
		await searchReplace.expectFound( 4 );

		await searchReplace.setToggle( searchReplace.matchCase, true );
		await searchReplace.expectFound( 1 );

		await searchReplace.search( 'WORD' );
		await searchReplace.expectFound( 1 );

		await searchReplace.search( 'wORD' );
		await searchReplace.expectFound( 0 );

		await searchReplace.setToggle( searchReplace.matchCase, false );
		await searchReplace.expectFound( 4 );
	} );

	test( 'matches phrases with spaces and punctuation', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Hello, world! Hello, world? hello,world' ),
		] );
		await searchReplace.open();
		await searchReplace.search( 'Hello, world' );
		await searchReplace.expectFound( 2 );
	} );

	test( 'matches parts of words', async ( { searchReplace } ) => {
		await searchReplace.setBlocks( [
			paragraph( 'cat catalog concatenate scat' ),
		] );
		await searchReplace.open();
		await searchReplace.search( 'cat' );
		await searchReplace.expectFound( 4 );
	} );

	test( 'treats regex characters literally when "Use regular expression" is off', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph(
				'Price: $9.99 (approx.) [sale] a+b a*b ^start end$ back\\slash {x} a|b f(x) 9x99'
			),
		] );
		await searchReplace.open();

		const literals: [ string, number ][] = [
			[ '$9.99', 1 ],
			[ '9.99', 1 ], // Not "9x99".
			[ '(approx.)', 1 ],
			[ '[sale]', 1 ],
			[ 'a+b', 1 ],
			[ 'a*b', 1 ],
			[ '^start', 1 ],
			[ 'end$', 1 ],
			[ 'back\\slash', 1 ],
			[ '{x}', 1 ],
			[ 'a|b', 1 ],
			[ '.', 2 ],
			[ '\\d+', 0 ],
		];
		for ( const [ search, count ] of literals ) {
			await searchReplace.search( search );
			await searchReplace.expectFound( count );
		}
	} );

	test( 'supports regular expressions when "Use regular expression" is on', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Call 555-1234 or 555-9876. Lorem ipsum lorem.' ),
		] );
		await searchReplace.open();

		await searchReplace.search( '\\d{3}-\\d{4}' );
		await searchReplace.expectFound( 0 );

		await searchReplace.setToggle( searchReplace.useRegex, true );
		await searchReplace.expectFound( 2 );

		const patterns: [ string, number ][] = [
			[ '\\d+', 4 ],
			[ '^Call', 1 ],
			[ 'lorem\\.$', 1 ],
			[ 'l.rem', 2 ],
			[ 'ipsum|Call', 2 ],
			[ '[0-9]{4}', 2 ],
			[ '\\bor\\b', 1 ],
			[ '(?<=555-)\\d+', 2 ],
		];
		for ( const [ search, count ] of patterns ) {
			await searchReplace.search( search );
			await searchReplace.expectFound( count );
		}
	} );

	test( 'regular expressions respect "Match case"', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'Lorem ipsum lorem LOREM' ),
		] );
		await searchReplace.open();
		await searchReplace.setToggle( searchReplace.useRegex, true );

		await searchReplace.search( 'l\\w+m' );
		await searchReplace.expectFound( 3 );

		await searchReplace.setToggle( searchReplace.matchCase, true );
		await searchReplace.expectFound( 1 );
	} );

	test( 'falls back to a literal search for an invalid regular expression', async ( {
		searchReplace,
		page,
	} ) => {
		const errors: string[] = [];
		page.on( 'pageerror', ( e ) => errors.push( e.message ) );

		await searchReplace.setBlocks( [ paragraph( 'f(x) = [y' ) ] );
		await searchReplace.open();
		await searchReplace.setToggle( searchReplace.useRegex, true );

		await searchReplace.search( '(' );
		await searchReplace.expectFound( 1 );
		await searchReplace.search( '[y' );
		await searchReplace.expectFound( 1 );
		await searchReplace.search( 'f(x' );
		await searchReplace.expectFound( 1 );

		// The modal is still usable.
		await expect( searchReplace.modal ).toBeVisible();
		expect( errors ).toEqual( [] );
	} );

	test( 'matches non-Latin, accented and emoji text', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph(
				'Café naïve café — Привет мир, привет! 日本語 🚀 rocket 🚀'
			),
		] );
		await searchReplace.open();

		for ( const [ search, count ] of [
			[ 'café', 2 ],
			[ 'naïve', 1 ],
			[ 'привет', 2 ],
			[ '日本語', 1 ],
			[ '🚀', 2 ],
			[ '—', 1 ],
		] as const ) {
			await searchReplace.search( search );
			await searchReplace.expectFound( count );
		}
	} );

	test( 'only matches visible text, never HTML tags or attributes', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph(
				'Visit <a href="https://example.com/lorem">lorem site</a>, read <strong>lorem</strong> and <em class="x">ipsum</em>.'
			),
		] );
		await searchReplace.open();

		for ( const [ search, count ] of [
			[ 'lorem', 2 ], // Link text + bold text, not the URL.
			[ 'href', 0 ],
			[ 'https', 0 ],
			[ 'example.com', 0 ],
			[ 'strong', 0 ],
			[ 'class', 0 ],
			[ 'ipsum', 1 ],
			[ 'lorem site', 1 ],
		] as const ) {
			await searchReplace.search( search );
			await searchReplace.expectFound( count );
		}
	} );

	test( 'does not search the post title', async ( {
		srfbe,
		searchReplace,
	} ) => {
		const post = await srfbe.createPost( { title: 'Lorem title' } );
		await searchReplace.edit( post.id );
		await searchReplace.setBlocks( [ paragraph( 'Lorem body' ) ] );

		await searchReplace.open();
		await searchReplace.search( 'Lorem' );
		await searchReplace.expectFound( 1 );
	} );

	test( 'counts matches separated only by formatting as separate text', async ( {
		searchReplace,
	} ) => {
		await searchReplace.setBlocks( [
			paragraph( 'one<strong>two</strong> onetwo' ),
		] );
		await searchReplace.open();

		await searchReplace.search( 'two' );
		await searchReplace.expectFound( 2 );
		await searchReplace.search( 'onetwo' );
		// The rich-text HTML is searched, so text split by a tag is not one match.
		await searchReplace.expectFound( 1 );
	} );

	test( 'searching does not modify the post', async ( {
		srfbe,
		searchReplace,
	} ) => {
		const post = await srfbe.createPost( {
			content:
				'<!-- wp:paragraph -->\n<p>Lorem ipsum lorem.</p>\n<!-- /wp:paragraph -->',
		} );
		await searchReplace.edit( post.id );
		expect( await searchReplace.isDirty() ).toBe( false );

		await searchReplace.open();
		await searchReplace.search( 'lorem' );
		await searchReplace.expectFound( 2 );
		await searchReplace.setToggle( searchReplace.matchCase, true );
		await searchReplace.setToggle( searchReplace.useRegex, true );
		await searchReplace.close();

		expect( await searchReplace.isDirty() ).toBe( false );
		expect( await searchReplace.contents() ).toEqual( [
			'Lorem ipsum lorem.',
		] );
	} );

	test.describe( 'HTML entities', () => {
		test( 'finds an ampersand once', async ( { searchReplace } ) => {
			await searchReplace.setBlocks( [ paragraph( 'Tom &amp; Jerry' ) ] );
			await searchReplace.open();
			await searchReplace.search( '&' );
			await searchReplace.expectFound( 1 );
		} );

		test( 'does not match the inside of an entity', async ( {
			searchReplace,
		} ) => {
			test.fail(
				true,
				'Known bug: the search runs on the rich-text HTML, so "amp" matches inside "&amp;" ' +
					'(and "lt"/"gt"/"nbsp" inside their entities). Remove once fixed.'
			);

			await searchReplace.setBlocks( [ paragraph( 'Tom &amp; Jerry' ) ] );
			await searchReplace.open();
			await searchReplace.search( 'amp' );
			await searchReplace.expectFound( 0 );
		} );

		test( 'finds "<" and ">" typed as text', async ( {
			searchReplace,
		} ) => {
			test.fail(
				true,
				'Known bug: "<" is stored as "&lt;" in the rich-text HTML, so searching for "<" finds nothing. ' +
					'Remove once fixed.'
			);

			await searchReplace.setBlocks( [
				paragraph( 'if a &lt; b and b &gt; c' ),
			] );
			await searchReplace.open();
			await searchReplace.search( '<' );
			await searchReplace.expectFound( 1 );
		} );
	} );
} );
