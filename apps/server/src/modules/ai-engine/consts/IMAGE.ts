/**
 * Image processing pipelines extracted from ai-docker.rest
 * These represent the available image processing endpoints
 */

/**
 * Available image processing tasks
 */
export enum IMAGE_TASK {
	IMAGE_CLASSIFICATION = "image-classification",
	IMAGE_SEGMENTATION = "image-segmentation",
	IMAGE_TO_TEXT = "image-to-text",
	OBJECT_DETECTION = "object-detection",
	VISUAL_QUESTION_ANSWERING = "visual-question-answering",
	/** Classification with custom labels (SigLIP, multilingual labels) */
	ZERO_SHOT_CLASSIFICATION = "zero-shot-classification",
	/** QR codes and barcodes (zxing-cpp) */
	BARCODE_READING = "barcode-reading",
	/** Face blurring (OpenCV YuNet) */
	ANONYMIZATION = "anonymization",
}

/** `anonymization` methods */
export enum IMAGE_ANONYMIZATION_METHOD {
	BLUR = "blur",
	PIXELATE = "pixelate",
	FILL = "fill",
}

/** `anonymization` output formats */
export enum IMAGE_FORMAT {
	JPEG = "jpeg",
	PNG = "png",
}
