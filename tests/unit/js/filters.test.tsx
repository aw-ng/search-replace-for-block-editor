describe( 'search-replace-for-block-editor.allowedBlocks', () => {
	it( 'passes and returns Blocks with filters applied', () => {
		jest.doMock( '@wordpress/hooks', () => ( {
			applyFilters: jest.fn( ( hook: string, arg: string[] ) => {
				return [ ...arg, 'core/table' ];
			} ),
		} ) );

		jest.doMock( '../../../src/core/utils', () => ( {
			getTextBlocks: jest.fn( () => {
				return [
					'core/paragraph',
					'core/pullquote',
					'core/preformatted',
				];
			} ),
			getAllowedBlocks: jest.fn( () => {
				const { applyFilters } = require( '@wordpress/hooks' );
				const { getTextBlocks } = require( '../../../src/core/utils' );
				return applyFilters(
					'search-replace-for-block-editor.allowedBlocks',
					getTextBlocks()
				);
			} ),
		} ) );

		const { getAllowedBlocks } = require( '../../../src/core/utils' );
		const blocks = getAllowedBlocks();
		expect( blocks ).toEqual( [
			'core/paragraph',
			'core/pullquote',
			'core/preformatted',
			'core/table',
		] );
		expect( blocks.length ).toEqual( 4 );
	} );

	it( 'passes and returns empty array of ', () => {
		jest.doMock( '@wordpress/hooks', () => ( {
			applyFilters: jest.fn( ( hook: string, arg: string[] ) => {
				return [];
			} ),
		} ) );

		jest.doMock( '../../../src/core/utils', () => ( {
			getTextBlocks: jest.fn( () => {
				return [
					'core/paragraph',
					'core/pullquote',
					'core/preformatted',
				];
			} ),
			getAllowedBlocks: jest.fn( () => {
				const { applyFilters } = require( '@wordpress/hooks' );
				const { getTextBlocks } = require( '../../../src/core/utils' );
				return applyFilters(
					'search-replace-for-block-editor.allowedBlocks',
					getTextBlocks()
				);
			} ),
		} ) );

		const { getAllowedBlocks } = require( '../../../src/core/utils' );
		const blocks = getAllowedBlocks();
		expect( blocks ).toEqual( [] );
		expect( blocks.length ).toEqual( 0 );
	} );

	afterEach( () => {
		jest.unmock( '@wordpress/hooks' );
		jest.unmock( '../../../src/core/utils' );
		jest.resetModules();
	} );
} );

describe( 'search-replace-for-block-editor.keyboardShortcut', () => {
	it( 'passes and returns the default keyboard shortcut', () => {
		jest.doMock( '@wordpress/hooks', () => ( {
			applyFilters: jest.fn( ( hook: string, arg: object ) => arg ),
		} ) );

		const { getShortcut } = require( '../../../src/core/utils' );
		const shortcut = getShortcut();
		expect( shortcut ).toStrictEqual( {
			character: 'f',
			modifier: 'primary',
		} );
	} );

	it( 'passes and returns a custom keyboard shortcut', () => {
		jest.doMock( '@wordpress/hooks', () => ( {
			applyFilters: jest.fn( ( hook: string, arg: object ) => {
				return { ...arg, character: 'j' };
			} ),
		} ) );

		const { getShortcut } = require( '../../../src/core/utils' );
		const shortcut = getShortcut();
		expect( shortcut ).toStrictEqual( {
			character: 'j',
			modifier: 'primary',
		} );
	} );

	afterEach( () => {
		jest.unmock( '@wordpress/hooks' );
		jest.unmock( '../../../src/core/utils' );
		jest.resetModules();
	} );
} );

describe( 'search-replace-for-block-editor.handleAttributeReplacement', () => {
	let replacements: number;

	/**
	 * Run the plugin's own filter the same way `replaceBlockAttribute`
	 * does i.e. with the literal search pattern built by the app.
	 *
	 * @param {string}  name              Block name.
	 * @param {any}     oldAttr           Block attribute.
	 * @param {string}  searchInput       Search text.
	 * @param {string}  replaceInput      Replace text.
	 * @param {boolean} isRegexExpression Is search text a regular expression.
	 *
	 * @return {Object} New Attribute & its changed status.
	 */
	const applyReplacement = (
		name: string,
		oldAttr: any,
		searchInput: string,
		replaceInput: string,
		isRegexExpression: boolean = false
	): { newAttr: any; isChanged: boolean } => {
		const { applyFilters } = require( '@wordpress/hooks' );
		const {
			escapeRegex,
			getPattern,
		} = require( '../../../src/core/utils' );

		require( '../../../src/core/filters' );

		return applyFilters(
			'search-replace-for-block-editor.handleAttributeReplacement',
			oldAttr,
			{
				name,
				pattern: new RegExp(
					getPattern(
						isRegexExpression
							? searchInput
							: escapeRegex( searchInput )
					),
					'gi'
				),
				handleAttributeReplacement: () => {
					replacements++;
					return replaceInput;
				},
			}
		);
	};

	/**
	 * Stand-in for the `RichTextData` instance that the Block Editor
	 * passes as cell content i.e. an object that serialises to HTML.
	 */
	class RichText {
		html: string;

		constructor( html: string ) {
			this.html = html;
		}

		toHTMLString(): string {
			return this.html;
		}

		toString(): string {
			return this.html;
		}

		toJSON(): string {
			return this.html;
		}
	}

	const getTableBody = () => [
		{
			cells: [
				{ content: 'Apples', tag: 'td' },
				{ content: 'Table of contents', tag: 'td', align: 'center' },
			],
		},
		{
			cells: [
				{ content: 'A cell with a tag', tag: 'td' },
				{ content: '', tag: 'td' },
			],
		},
	];

	beforeEach( () => {
		jest.resetModules();
		replacements = 0;
	} );

	it( 'passes and replaces the text of Table cells', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			getTableBody(),
			'apples',
			'Pears'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr ).toEqual( [
			{
				cells: [
					{ content: 'Pears', tag: 'td' },
					{
						content: 'Table of contents',
						tag: 'td',
						align: 'center',
					},
				],
			},
			{
				cells: [
					{ content: 'A cell with a tag', tag: 'td' },
					{ content: '', tag: 'td' },
				],
			},
		] );
	} );

	it( 'passes and leaves Table unchanged if text is not found', () => {
		const { isChanged } = applyReplacement(
			'core/table',
			getTableBody(),
			'oranges',
			'Pears'
		);

		expect( isChanged ).toBe( false );
		expect( replacements ).toBe( 0 );
	} );

	it( 'passes and replaces only Table cell text that matches a Table property name', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			getTableBody(),
			'content',
			'copy'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr[ 0 ].cells ).toEqual( [
			{ content: 'Apples', tag: 'td' },
			{ content: 'Table of copys', tag: 'td', align: 'center' },
		] );
		expect( newAttr[ 1 ].cells ).toEqual( getTableBody()[ 1 ].cells );
	} );

	it.each( [ 'cells', 'tag', 'td', 'align', 'center' ] )(
		'passes and does not match the Table property name or value: %s',
		( searchInput ) => {
			const body = [
				{
					cells: [
						{ content: 'Apples', tag: 'td', align: 'center' },
					],
				},
			];

			const { isChanged } = applyReplacement(
				'core/table',
				body,
				searchInput,
				'x'
			);

			expect( isChanged ).toBe( false );
			expect( replacements ).toBe( 0 );
		}
	);

	it.each( [ '[', ']', '{', '}', '"', ',', ':' ] )(
		'passes and does not throw if search text is a JSON character: %s',
		( searchInput ) => {
			// Every Table has an empty head & foot by default.
			[ getTableBody(), [] ].forEach( ( oldAttr ) => {
				let result: { newAttr: any; isChanged: boolean };

				expect( () => {
					result = applyReplacement(
						'core/table',
						oldAttr,
						searchInput,
						''
					);
				} ).not.toThrow();

				expect( result.isChanged ).toBe( false );
				expect( result.newAttr ).toEqual( oldAttr );
			} );

			expect( replacements ).toBe( 0 );
		}
	);

	it( 'passes and replaces punctuation within the text of Table cells', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			[ { cells: [ { content: 'Say "hello", world', tag: 'td' } ] } ],
			'"',
			"'"
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 2 );
		expect( newAttr ).toEqual( [
			{ cells: [ { content: "Say 'hello', world", tag: 'td' } ] },
		] );
	} );

	it( 'passes and does not replace HTML markup within Table cells', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			[
				{
					cells: [
						{
							content: '<strong>Be strong</strong>',
							tag: 'th',
							scope: 'col',
						},
					],
				},
			],
			'strong',
			'bold'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr ).toEqual( [
			{
				cells: [
					{
						content: '<strong>Be bold</strong>',
						tag: 'th',
						scope: 'col',
					},
				],
			},
		] );
	} );

	it( 'passes and keeps the Table structure if a regular expression matches everything', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			[ { cells: [ { content: 'Apples', tag: 'td' } ] } ],
			'.+',
			'',
			true
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr ).toEqual( [
			{ cells: [ { content: '', tag: 'td' } ] },
		] );
	} );

	it( 'passes and replaces rich text content of Table cells', () => {
		const untouched = new RichText( 'Table of contents' );
		const body = [
			{
				cells: [
					{ content: new RichText( 'Apples' ), tag: 'td' },
					{ content: untouched, tag: 'td' },
				],
			},
		];

		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			body,
			'apples',
			'Pears'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr[ 0 ].cells[ 0 ] ).toEqual( {
			content: 'Pears',
			tag: 'td',
		} );
		expect( newAttr[ 0 ].cells[ 1 ].content ).toBe( untouched );
	} );

	it( 'passes and replaces the text of Table caption', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			'A "quoted" caption',
			'"',
			"'"
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 2 );
		expect( newAttr ).toBe( "A 'quoted' caption" );
	} );

	it( 'passes and replaces the rich text of Table caption', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			new RichText( 'Fruit prices' ),
			'fruit',
			'Vegetable'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr ).toBe( 'Vegetable prices' );
	} );

	it( 'passes and leaves Table caption unchanged if text is not found', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/table',
			'',
			'"',
			"'"
		);

		expect( isChanged ).toBe( false );
		expect( replacements ).toBe( 0 );
		expect( newAttr ).toBe( '' );
	} );

	it( 'passes and replaces the text of other blocks', () => {
		const { newAttr, isChanged } = applyReplacement(
			'core/paragraph',
			'Table of <em>contents</em>',
			'content',
			'copy'
		);

		expect( isChanged ).toBe( true );
		expect( replacements ).toBe( 1 );
		expect( newAttr ).toBe( 'Table of <em>copys</em>' );
	} );
} );
