const px = (value) => {
    const numeric = Number.parseFloat(value);
    return Number.isFinite(numeric) ? numeric : 0;
};

/**
 * Geometry for the macro mirror that sits behind a multiline textarea.
 *
 * The mirror is absolutely positioned against the input root's padding box, while the textarea
 * lives in the root's content box. Its padding therefore has to combine the root padding with the
 * textarea's own padding, and its border-box width has to include the root padding around the
 * textarea's text area. Missing either piece makes the mirror wrap at a different column, so the
 * visible glyphs drift away from the native caret and selection rectangles.
 *
 * @param {Object} input
 * @param {CSSStyleDeclaration|null} input.rootStyle Computed style of the textarea's input root
 * @param {CSSStyleDeclaration} input.textareaStyle Computed style of the textarea
 * @param {number} input.textareaWidth Fractional border-box width of the textarea
 * @param {number} input.textareaOffsetWidth Rounded outer width used to derive the scrollbar width
 * @param {number} input.textareaClientWidth Width without border and scrollbar
 * @returns {{ width: number, paddingTop: number, paddingRight: number, paddingBottom: number, paddingLeft: number }}
 */
export function measureHighlightOverlay({
    rootStyle,
    textareaStyle,
    textareaWidth,
    textareaOffsetWidth,
    textareaClientWidth,
}) {
    const rootTop = px(rootStyle?.paddingTop);
    const rootRight = px(rootStyle?.paddingRight);
    const rootBottom = px(rootStyle?.paddingBottom);
    const rootLeft = px(rootStyle?.paddingLeft);

    const textTop = px(textareaStyle?.paddingTop);
    const textRight = px(textareaStyle?.paddingRight);
    const textBottom = px(textareaStyle?.paddingBottom);
    const textLeft = px(textareaStyle?.paddingLeft);

    const borderX = px(textareaStyle?.borderLeftWidth) + px(textareaStyle?.borderRightWidth);
    // clientWidth already excludes borders and a scrollbar, while the fractional rect width does
    // not. Subtracting the difference keeps both layers identical even when the field scrolls.
    const scrollbar = Math.max(0, textareaOffsetWidth - textareaClientWidth - borderX);

    return {
        width: Math.max(0, textareaWidth - borderX - scrollbar + rootLeft + rootRight),
        paddingTop: rootTop + textTop,
        paddingRight: rootRight + textRight,
        paddingBottom: rootBottom + textBottom,
        paddingLeft: rootLeft + textLeft,
    };
}
