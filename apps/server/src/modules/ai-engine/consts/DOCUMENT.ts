/**
 * Document (PDF / scanned image) processing constants
 */

/**
 * Available document tasks (Docling)
 */
export enum DOCUMENT_TASK {
	/** PDF / image → Markdown, text, HTML or JSON (layout, reading order, tables) */
	PARSING = "parsing",
	/** PDF / image → tables as rows */
	TABLE_EXTRACTION = "table-extraction",
}

/** `parsing` output formats */
export enum DOCUMENT_FORMAT {
	MARKDOWN = "markdown",
	TEXT = "text",
	HTML = "html",
	JSON = "json",
}
