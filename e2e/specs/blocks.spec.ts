import {
	cell,
	group,
	heading,
	list,
	paragraph,
	type BlockRepresentation,
} from '../utils/srfbe';
import { expect, test } from '../utils/test';

/**
 * Which blocks and which attributes are searched/replaced
 * (`src/core/filters.tsx`, `getAllowedBlocks()` = every "text" category block):
 *
 * - `content` by default,
 * - quote `citation`, pullquote `value` + `citation`, details `summary`,
 * - table `head` / `body` / `foot` cell contents + `caption`,
 * - inner blocks at any depth, whatever their parent,
 * - never blocks outside the "text" category (buttons, images...).
 */
test.describe( 'Blocks', () => {
	test.beforeEach( async ( { srfbe, searchReplace } ) => {
		await srfbe.resetSite();
		const post = await srfbe.createPost();
		await searchReplace.edit( post.id );
	} );

	/** Search, check the count, replace, check the count; return the blocks. */
	async function searchAndReplace(
		searchReplace: import('../utils/search-replace').SearchReplace,
		blocks: BlockRepresentation[],
		count: number
	) {
		await searchReplace.setBlocks( blocks );
		await searchReplace.open();
		await searchReplace.search( 'TOKEN' );
		await searchReplace.expectFound( count );
		await searchReplace.replaceField.fill( 'DONE' );
		await searchReplace.replaceButton.click();
		if ( count ) {
			await searchReplace.expectReplaced( count );
		}
		return ( await searchReplace.getBlocks() ) as BlockRepresentation[];
	}

	test( 'Paragraph', async ( { searchReplace } ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[ paragraph( 'TOKEN paragraph TOKEN' ) ],
			2
		);
		expect( block.attributes?.content ).toBe( 'DONE paragraph DONE' );
	} );

	test( 'Heading (every level)', async ( { searchReplace } ) => {
		const blocks = await searchAndReplace(
			searchReplace,
			[ 1, 2, 3, 4, 5, 6 ].map( ( level ) =>
				heading( `TOKEN h${ level }`, level )
			),
			6
		);
		expect( blocks.map( ( b ) => b.attributes?.content ) ).toEqual(
			[ 1, 2, 3, 4, 5, 6 ].map( ( l ) => `DONE h${ l }` )
		);
		expect( blocks.map( ( b ) => b.attributes?.level ) ).toEqual( [
			1, 2, 3, 4, 5, 6,
		] );
	} );

	test( 'List and list items (nested lists too)', async ( {
		searchReplace,
	} ) => {
		const nested: BlockRepresentation = {
			name: 'core/list',
			innerBlocks: [
				{
					name: 'core/list-item',
					attributes: { content: 'TOKEN parent' },
					innerBlocks: [ list( 'TOKEN child' ) ],
				},
				{ name: 'core/list-item', attributes: { content: 'plain' } },
			],
		};
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				nested,
				{ ...list( 'TOKEN ordered' ), attributes: { ordered: true } },
			],
			3
		);

		expect( block.innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE parent'
		);
		expect(
			block.innerBlocks?.[ 0 ].innerBlocks?.[ 0 ].innerBlocks?.[ 0 ]
				.attributes?.content
		).toBe( 'DONE child' );
		expect( block.innerBlocks?.[ 1 ].attributes?.content ).toBe( 'plain' );
	} );

	test( 'Quote: inner paragraphs and the citation', async ( {
		searchReplace,
	} ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/quote',
					attributes: { citation: 'TOKEN author' },
					innerBlocks: [
						paragraph( 'TOKEN quote one' ),
						paragraph( 'TOKEN quote two' ),
					],
				},
			],
			3
		);
		expect( block.attributes?.citation ).toBe( 'DONE author' );
		expect(
			block.innerBlocks?.map( ( b ) => b.attributes?.content )
		).toEqual( [ 'DONE quote one', 'DONE quote two' ] );
	} );

	test( 'Pullquote: the quote and the citation', async ( {
		searchReplace,
	} ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/pullquote',
					attributes: {
						value: 'TOKEN pull TOKEN',
						citation: 'TOKEN cite',
					},
				},
			],
			3
		);
		expect( block.attributes?.value ).toBe( 'DONE pull DONE' );
		expect( block.attributes?.citation ).toBe( 'DONE cite' );
	} );

	test( 'Details: the summary and the hidden content', async ( {
		searchReplace,
	} ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/details',
					attributes: { summary: 'TOKEN summary' },
					innerBlocks: [ paragraph( 'TOKEN hidden' ) ],
				},
			],
			2
		);
		expect( block.attributes?.summary ).toBe( 'DONE summary' );
		expect( block.innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE hidden'
		);
	} );

	test( 'Code', async ( { searchReplace } ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/code',
					attributes: {
						content: 'const TOKEN = 1;<br>return TOKEN;',
					},
				},
			],
			2
		);
		expect( block.attributes?.content ).toBe(
			'const DONE = 1;<br>return DONE;'
		);
	} );

	test( 'Preformatted', async ( { searchReplace } ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/preformatted',
					attributes: { content: 'TOKEN   spaced<br>TOKEN' },
				},
			],
			2
		);
		expect( block.attributes?.content ).toBe( 'DONE   spaced<br>DONE' );
	} );

	test( 'Verse', async ( { searchReplace } ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/verse',
					attributes: {
						content: 'Roses are TOKEN<br>violets are TOKEN',
					},
				},
			],
			2
		);
		expect( block.attributes?.content ).toBe(
			'Roses are DONE<br>violets are DONE'
		);
	} );

	test( 'Classic (freeform)', async ( { searchReplace } ) => {
		const [ block ] = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/freeform',
					attributes: {
						content: '<p>TOKEN classic <strong>TOKEN</strong></p>',
					},
				},
			],
			2
		);
		expect( block.attributes?.content ).toBe(
			'<p>DONE classic <strong>DONE</strong></p>'
		);
	} );

	test.describe( 'Table', () => {
		const table = (): BlockRepresentation => ( {
			name: 'core/table',
			attributes: {
				head: [
					{
						cells: [
							cell( 'TOKEN head', 'th' ),
							cell( 'Head 2', 'th' ),
						],
					},
				],
				body: [
					{
						cells: [
							cell( 'TOKEN body <strong>TOKEN</strong>' ),
							cell( 'cells', 'td', { align: 'right' } ),
						],
					},
					{ cells: [ cell( 'Row two', 'td', { colspan: 2 } ) ] },
				],
				foot: [
					{ cells: [ cell( 'TOKEN foot', 'td' ), cell( '', 'td' ) ] },
				],
				caption: 'TOKEN caption',
			},
		} );

		test( 'head, body and foot cells and the caption', async ( {
			searchReplace,
		} ) => {
			const [ block ] = await searchAndReplace(
				searchReplace,
				[ table() ],
				5
			);
			const a = block.attributes as any;

			expect( a.head[ 0 ].cells[ 0 ].content ).toBe( 'DONE head' );
			expect( a.body[ 0 ].cells[ 0 ].content ).toBe(
				'DONE body <strong>DONE</strong>'
			);
			expect( a.foot[ 0 ].cells[ 0 ].content ).toBe( 'DONE foot' );
			expect( a.caption ).toBe( 'DONE caption' );
		} );

		test( 'keeps the table structure (rows, tags, colspan, alignment, untouched cells)', async ( {
			searchReplace,
		} ) => {
			const [ block ] = await searchAndReplace(
				searchReplace,
				[ table() ],
				5
			);
			const a = block.attributes as any;

			expect( a.head ).toHaveLength( 1 );
			expect( a.body ).toHaveLength( 2 );
			expect( a.foot ).toHaveLength( 1 );
			expect( a.head[ 0 ].cells.map( ( c: any ) => c.tag ) ).toEqual( [
				'th',
				'th',
			] );
			expect( a.body[ 0 ].cells[ 1 ] ).toMatchObject( {
				content: 'cells',
				tag: 'td',
				align: 'right',
			} );
			expect( a.body[ 1 ].cells[ 0 ] ).toMatchObject( {
				content: 'Row two',
				tag: 'td',
				colspan: 2,
			} );
			expect( a.head[ 0 ].cells[ 1 ].content ).toBe( 'Head 2' );
		} );

		test( 'never matches the table data structure itself', async ( {
			searchReplace,
		} ) => {
			await searchReplace.setBlocks( [ table() ] );
			await searchReplace.open();

			// Keys and values of the cell objects, not text.
			for ( const search of [
				'tag',
				'th',
				'td',
				'colspan',
				'align',
				'right',
				'content',
				'{',
				'"',
			] ) {
				await searchReplace.search( search );
				await searchReplace.expectFound( 0 );
			}

			// …but a cell whose text is "cells" is found.
			await searchReplace.search( 'cells' );
			await searchReplace.expectFound( 1 );
		} );

		test( 'the table still renders after a replacement', async ( {
			searchReplace,
			editor,
		} ) => {
			await searchAndReplace( searchReplace, [ table() ], 5 );
			await searchReplace.close();

			const canvasTable = editor.canvas.locator(
				'figure.wp-block-table table'
			);
			await expect(
				canvasTable.locator( 'thead th' ).first()
			).toHaveText( 'DONE head' );
			await expect( canvasTable.locator( 'tbody tr' ) ).toHaveCount( 2 );
			await expect(
				editor.canvas.locator( 'figure.wp-block-table figcaption' )
			).toHaveText( 'DONE caption' );
		} );
	} );

	test( 'inner blocks of layout blocks (group, columns, nested at any depth)', async ( {
		searchReplace,
	} ) => {
		const blocks = await searchAndReplace(
			searchReplace,
			[
				group( paragraph( 'TOKEN in group' ), {
					name: 'core/columns',
					innerBlocks: [
						{
							name: 'core/column',
							innerBlocks: [ heading( 'TOKEN in column 1' ) ],
						},
						{
							name: 'core/column',
							innerBlocks: [
								group( group( paragraph( 'TOKEN deep' ) ) ),
							],
						},
					],
				} ),
				{
					name: 'core/media-text',
					innerBlocks: [ paragraph( 'TOKEN media text' ) ],
				},
				{
					name: 'core/cover',
					attributes: { customOverlayColor: '#000', dimRatio: 50 },
					innerBlocks: [ paragraph( 'TOKEN cover' ) ],
				},
			],
			5
		);

		expect( blocks[ 0 ].innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE in group'
		);
		const columns = blocks[ 0 ].innerBlocks?.[ 1 ].innerBlocks!;
		expect( columns[ 0 ].innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE in column 1'
		);
		expect(
			columns[ 1 ].innerBlocks?.[ 0 ].innerBlocks?.[ 0 ]
				.innerBlocks?.[ 0 ].attributes?.content
		).toBe( 'DONE deep' );
		expect( blocks[ 1 ].innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE media text'
		);
		expect( blocks[ 2 ].innerBlocks?.[ 0 ].attributes?.content ).toBe(
			'DONE cover'
		);
	} );

	test( 'ignores blocks outside the "text" category', async ( {
		searchReplace,
		editor,
	} ) => {
		const blocks = await searchAndReplace(
			searchReplace,
			[
				{
					name: 'core/buttons',
					innerBlocks: [
						{
							name: 'core/button',
							attributes: { text: 'TOKEN button' },
						},
					],
				},
				{
					name: 'core/image',
					attributes: {
						url: '/wp-includes/images/w-logo-blue.png',
						alt: 'TOKEN alt',
						caption: 'TOKEN caption',
					},
				},
				{
					name: 'core/html',
					attributes: { content: '<p>TOKEN html</p>' },
				},
				{ name: 'core/shortcode', attributes: { text: '[TOKEN]' } },
				paragraph( 'TOKEN paragraph' ),
			],
			1
		);

		expect( blocks[ 0 ].innerBlocks?.[ 0 ].attributes?.text ).toBe(
			'TOKEN button'
		);
		expect( blocks[ 1 ].attributes ).toMatchObject( {
			alt: 'TOKEN alt',
			caption: 'TOKEN caption',
		} );
		// Custom HTML is not exposed by getBlocks(); check the serialised post.
		expect( await editor.getEditedPostContent() ).toContain(
			'<p>TOKEN html</p>'
		);
		expect( blocks[ 3 ].attributes?.text ).toBe( '[TOKEN]' );
		expect( blocks[ 4 ].attributes?.content ).toBe( 'DONE paragraph' );
	} );

	test( 'a mix of every supported block in one go', async ( {
		searchReplace,
	} ) => {
		await searchAndReplace(
			searchReplace,
			[
				paragraph( 'TOKEN' ),
				heading( 'TOKEN' ),
				list( 'TOKEN' ),
				{
					name: 'core/quote',
					attributes: { citation: 'TOKEN' },
					innerBlocks: [ paragraph( 'TOKEN' ) ],
				},
				{
					name: 'core/pullquote',
					attributes: { value: 'TOKEN', citation: 'TOKEN' },
				},
				{
					name: 'core/details',
					attributes: { summary: 'TOKEN' },
					innerBlocks: [ paragraph( 'TOKEN' ) ],
				},
				{ name: 'core/code', attributes: { content: 'TOKEN' } },
				{ name: 'core/preformatted', attributes: { content: 'TOKEN' } },
				{ name: 'core/verse', attributes: { content: 'TOKEN' } },
				{
					name: 'core/table',
					attributes: {
						body: [ { cells: [ cell( 'TOKEN' ) ] } ],
						caption: 'TOKEN',
					},
				},
			],
			14
		);
		await searchReplace.search( 'DONE' );
		await searchReplace.expectFound( 14 );
		await searchReplace.search( 'TOKEN' );
		await searchReplace.expectFound( 0 );
	} );
} );
