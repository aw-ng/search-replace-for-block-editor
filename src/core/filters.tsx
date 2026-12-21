import { addAction, addFilter } from '@wordpress/hooks';

/**
 * Replace Table Attribute.
 *
 * This function replaces the text of a Table block attribute
 * i.e. the content of each cell (head, body & foot) or the caption,
 * and leaves the structure of the attribute untouched.
 *
 * @since 1.12.1
 *
 * @param {any}      oldAttr                    Old Attribute.
 * @param {RegExp}   pattern                    Search pattern.
 * @param {Function} handleAttributeReplacement Handle Attribute Replacement.
 *
 * @return {Object} New Attribute & its changed status.
 */
const replaceTableAttribute = (
	oldAttr: any,
	pattern: RegExp,
	handleAttributeReplacement: () => string
): { newAttr: any; isChanged: boolean } => {
	let isChanged: boolean = false;

	/**
	 * Replace Text.
	 *
	 * @param {any} text Rich text i.e. HTML string or RichTextData.
	 * @return {any} Replaced HTML string or the untouched text.
	 */
	const replaceText = ( text: any ): any => {
		// Bail out, if not rich text.
		if (
			'string' !== typeof text &&
			'function' !== typeof text?.toHTMLString
		) {
			return text;
		}

		const oldText: string = String( text );
		const newText: string = oldText.replace(
			pattern,
			handleAttributeReplacement
		);

		if ( newText === oldText ) {
			return text;
		}

		isChanged = true;

		return newText;
	};

	// Caption.
	if ( ! Array.isArray( oldAttr ) ) {
		const newCaption = replaceText( oldAttr );

		return { newAttr: newCaption, isChanged };
	}

	// Head, Body & Foot.
	const newAttr = oldAttr.map( ( row: any ) => {
		if ( ! Array.isArray( row?.cells ) ) {
			return row;
		}

		return {
			...row,
			cells: row.cells.map( ( cell: any ) => {
				const content = replaceText( cell?.content );

				return content === cell?.content ? cell : { ...cell, content };
			} ),
		};
	} );

	return { newAttr, isChanged };
};

/**
 * Replace Block Attribute.
 *
 * This function replaces the block attribute
 * based on the block name.
 *
 * @since 1.4.0
 *
 * @param {Function} replaceBlockAttribute Replace Block Attribute.
 * @param {string}   name                  Block Name.
 * @param {any}      args                  Block Arguments.
 *
 * @return {void}
 */
addAction(
	'search-replace-for-block-editor.replaceBlockAttribute',
	'srfbe',
	( replaceBlockAttribute, name, args ) => {
		switch ( name ) {
			case 'core/quote':
				replaceBlockAttribute( args, 'citation' );
				break;

			case 'core/pullquote':
				replaceBlockAttribute( args, 'value' );
				replaceBlockAttribute( args, 'citation' );
				break;

			case 'core/details':
				replaceBlockAttribute( args, 'summary' );
				break;

			case 'core/table':
				replaceBlockAttribute( args, 'head' );
				replaceBlockAttribute( args, 'body' );
				replaceBlockAttribute( args, 'foot' );
				replaceBlockAttribute( args, 'caption' );
				break;

			default:
				replaceBlockAttribute( args, 'content' );
				break;
		}
	}
);

/**
 * Filter the way we handle the attribute replacement
 * to cater for special types of blocks.
 *
 * @since 1.6.0
 *
 * @param {any}      oldAttr                    Old Attribute.
 * @param {string}   name                       Block Name.
 * @param {RegExp}   pattern                    Search pattern.
 * @param {Function} handleAttributeReplacement Handle Attribute Replacement.
 *
 * @return {Object}
 */
addFilter(
	'search-replace-for-block-editor.handleAttributeReplacement',
	'srfbe',
	( oldAttr, args ) => {
		const { name, pattern, handleAttributeReplacement } = args;

		switch ( name ) {
			case 'core/table':
				return replaceTableAttribute(
					oldAttr,
					pattern,
					handleAttributeReplacement
				);

			default:
				const defaultString: string = oldAttr.replace(
					pattern,
					handleAttributeReplacement
				);

				return {
					newAttr: defaultString,
					isChanged: defaultString !== oldAttr,
				};
		}
	}
);
