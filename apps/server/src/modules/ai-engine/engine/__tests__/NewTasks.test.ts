import axios from "axios"
import type { TAiArguments } from "../../@types"
import { AUDIO_TASK } from "../../consts/AUDIO"
import { DATA_TASK } from "../../consts/DATA"
import { DOCUMENT_TASK } from "../../consts/DOCUMENT"
import { IMAGE_TASK } from "../../consts/IMAGE"
import { OCR_TASK } from "../../consts/OCR"
import { TEXT_TASK } from "../../consts/TEXT"
import { Audio } from "../Audio"
import { Data, ToNumber, ToSeries } from "../Data"
import { Document } from "../Document"
import { Image } from "../Image"
import { Ocr } from "../Ocr"
import { Text } from "../Text"

const spyAxios = vi.spyOn(axios, "post")

function respond(result: unknown) {
	spyAxios.mockImplementationOnce(() => Promise.resolve({ data: { result }, status: 200 }))
}

/** body of the n-th axios.post call */
function body(call = 0): { input_data: unknown; params: unknown } {
	return spyAxios.mock.calls[call]?.[1] as { input_data: unknown; params: unknown }
}

const args = (value: Record<string, unknown>) => value as unknown as TAiArguments

describe("new AI tasks", () => {
	beforeEach(() => {
		spyAxios.mockReset()
	})

	describe("Text list tasks", () => {
		const text = new Text()
		beforeAll(async () => {
			await text.Prepare()
		})

		it("registers a RunTask and a docker service for every new task", () => {
			for (const task of [
				TEXT_TASK.PII_DETECTION,
				TEXT_TASK.ENTITY_EXTRACTION,
				TEXT_TASK.STRUCTURED_EXTRACTION,
				TEXT_TASK.EMBEDDING,
				TEXT_TASK.FEW_SHOT_CLASSIFICATION,
				TEXT_TASK.ADDRESS_PARSING,
				TEXT_TASK.VALUE_NORMALIZATION,
			]) {
				expect(text.RunTask[task]).toBeTypeOf("function")
				expect(text.AiDockerService[`text-${task}`]?.Name).toBe(`text-${task}`)
			}
		})

		it("pii-detection: one request for the batch, entities + masked text per input", async () => {
			respond([
				{ entities: [{ label: "email", text: "a@b.fr", start: 8, end: 14, score: 0.99 }], masked: "Contact [EMAIL]" },
				{ entities: [], masked: "Bonjour" },
			])

			const out = await text.RunListTask(TEXT_TASK.PII_DETECTION, [
				args({ task: TEXT_TASK.PII_DETECTION, data: "Contact a@b.fr", params: { threshold: 0.4 } }),
				args({ task: TEXT_TASK.PII_DETECTION, data: "Bonjour", params: { threshold: 0.4 } }),
			])

			expect(spyAxios).toHaveBeenCalledTimes(1)
			expect(body()).toEqual({ input_data: ["Contact a@b.fr", "Bonjour"], params: { threshold: 0.4 } })
			expect(out).toEqual([
				{
					pii: {
						entities: [{ label: "email", text: "a@b.fr", start: 8, end: 14, score: 0.99 }],
						masked: "Contact [EMAIL]",
					},
				},
				{ pii: { entities: [], masked: "Bonjour" } },
			])
		})

		it("entity-extraction: single row through RunTask returns the entities", async () => {
			respond([[{ label: "product", text: "iPhone 15", start: 9, end: 18, score: 0.8 }]])

			const out = await text.RunTask[TEXT_TASK.ENTITY_EXTRACTION]!(
				args({ task: TEXT_TASK.ENTITY_EXTRACTION, data: "J'achète iPhone 15", params: { labels: ["product"] } }),
			)

			expect(body()).toEqual({ input_data: ["J'achète iPhone 15"], params: { labels: ["product"] } })
			expect(out).toEqual({ entities: [{ label: "product", text: "iPhone 15", start: 9, end: 18, score: 0.8 }] })
		})

		it("structured-extraction: maps max-tokens and keeps the template", async () => {
			respond([{ total: "12 EUR" }, null])
			const params = { template: { total: "" }, "max-tokens": 128 }

			const out = await text.RunListTask(TEXT_TASK.STRUCTURED_EXTRACTION, [
				args({ task: TEXT_TASK.STRUCTURED_EXTRACTION, data: "Total: 12 EUR", params }),
				args({ task: TEXT_TASK.STRUCTURED_EXTRACTION, data: "???", params }),
			])

			expect(body().params).toEqual({ template: { total: "" }, max_new_tokens: 128 })
			expect(out).toEqual([{ extraction: { total: "12 EUR" } }, { extraction: null }])
		})

		it("embedding: default params are not sent", async () => {
			respond([[0.1, 0.2, 0.3]])

			const out = await text.RunListTask(TEXT_TASK.EMBEDDING, [args({ task: TEXT_TASK.EMBEDDING, data: "hello" })])

			expect(body().params).toEqual({})
			expect(out).toEqual([{ embedding: [0.1, 0.2, 0.3] }])
		})

		it("few-shot-classification: returns label, score and scores", async () => {
			const result = { label: "billing", score: 0.7, scores: { billing: 0.7, delivery: 0.2 } }
			respond([result])
			const examples = { billing: ["refund"], delivery: ["parcel late"] }

			const out = await text.RunListTask(TEXT_TASK.FEW_SHOT_CLASSIFICATION, [
				args({ task: TEXT_TASK.FEW_SHOT_CLASSIFICATION, data: "rembourse moi", params: { examples, threshold: 0.3 } }),
			])

			expect(body().params).toEqual({ examples, threshold: 0.3 })
			expect(out).toEqual([{ classification: result }])
		})

		it("address-parsing: language / country hints", async () => {
			respond([{ house_number: "10", road: "rue de la paix", postcode: "75002", city: "paris" }])

			const out = await text.RunListTask(TEXT_TASK.ADDRESS_PARSING, [
				args({ task: TEXT_TASK.ADDRESS_PARSING, data: "10 rue de la Paix 75002 Paris", params: { country: "FR" } }),
			])

			expect(body().params).toEqual({ country: "FR" })
			expect(out).toEqual([{ address: { house_number: "10", road: "rue de la paix", postcode: "75002", city: "paris" } }])
		})

		it("value-normalization: kebab-case params become snake_case, unparsable → null", async () => {
			respond([{ type: "date", value: "2026-03-12", text: "12/03/2026" }, null])
			const params = { type: "date", lang: "fr", "date-order": "DMY" }

			const out = await text.RunListTask(TEXT_TASK.VALUE_NORMALIZATION, [
				args({ task: TEXT_TASK.VALUE_NORMALIZATION, data: "12/03/2026", params }),
				args({ task: TEXT_TASK.VALUE_NORMALIZATION, data: "n/a", params }),
			])

			expect(body().params).toEqual({ type: "date", lang: "fr", date_order: "DMY" })
			expect(out).toEqual([{ value: { type: "date", value: "2026-03-12", text: "12/03/2026" } }, { value: null }])
		})

		it("throws when the service returns fewer results than inputs", async () => {
			respond([[0.1]])

			await expect(
				text.RunListTask(TEXT_TASK.EMBEDDING, [
					args({ task: TEXT_TASK.EMBEDDING, data: "a" }),
					args({ task: TEXT_TASK.EMBEDDING, data: "b" }),
				]),
			).rejects.toThrow(/length mismatch/)
		})

		it("throws when data is missing", async () => {
			await expect(text.RunListTask(TEXT_TASK.EMBEDDING, [args({ task: TEXT_TASK.EMBEDDING })])).rejects.toThrow()
		})
	})

	describe("Image", () => {
		const image = new Image()

		it("zero-shot-classification: { label: score } like text zero-shot", async () => {
			respond([
				{ label: "chat", score: 0.9 },
				{ label: "chien", score: 0.1 },
			])

			const out = await image.ZeroShotClassification(
				args({ task: IMAGE_TASK.ZERO_SHOT_CLASSIFICATION, data: "b64", params: { labels: ["chat", "chien"] } }),
			)

			expect(body()).toEqual({ input_data: "b64", params: { labels: ["chat", "chien"] } })
			expect(out).toEqual({ zeroshot: { chat: 0.9, chien: 0.1 } })
		})

		it("zero-shot-classification: labels are required", async () => {
			await expect(
				image.ZeroShotClassification(args({ task: IMAGE_TASK.ZERO_SHOT_CLASSIFICATION, data: "b64" })),
			).rejects.toThrow()
		})

		it("barcode-reading: list of barcodes", async () => {
			const barcode = { format: "QRCode", text: "https://example.com", position: { x: 1, y: 2, width: 3, height: 4 } }
			respond([barcode])

			const out = await image.BarcodeReading(
				args({ task: IMAGE_TASK.BARCODE_READING, data: "b64", params: { formats: ["QRCode"] } }),
			)

			expect(body().params).toEqual({ formats: ["QRCode"] })
			expect(out).toEqual({ barcodes: [barcode] })
		})

		it("anonymization: image + faces", async () => {
			respond({ image: "b64-out", faces: [{ score: 0.9, box: { xmin: 1, ymin: 2, xmax: 3, ymax: 4 } }] })

			const out = await image.Anonymization(
				args({ task: IMAGE_TASK.ANONYMIZATION, data: "b64", params: { method: "pixelate" } }),
			)

			expect(body().params).toEqual({ method: "pixelate" })
			expect(out).toEqual({
				anonymization: { image: "b64-out", faces: [{ score: 0.9, box: { xmin: 1, ymin: 2, xmax: 3, ymax: 4 } }] },
			})
		})
	})

	describe("Ocr handwriting", () => {
		const ocr = new Ocr()

		it("returns trimmed text and lines", async () => {
			respond({ text: " Hello\nworld ", lines: [{ text: "Hello" }, { text: "world" }] })

			const out = await ocr.HandwritingToString(args({ task: OCR_TASK.HANDWRITING_TO_STRING, data: "b64" }))

			expect(body()).toEqual({ input_data: "b64", params: undefined })
			expect(out).toEqual({ ocr: { text: "Hello\nworld", lines: [{ text: "Hello" }, { text: "world" }] } })
		})

		it("registers its own service next to the Tesseract one", async () => {
			await ocr.Prepare()
			expect(ocr.AiDockerService.ocr?.Name).toBe("ocr")
			expect(ocr.AiDockerService["ocr-handwriting-to-string"]?.InternalUrl).toBe("/ocr-handwriting")
		})
	})

	describe("Audio speaker-diarization", () => {
		const audio = new Audio()

		it("maps max-speakers and trims segment texts", async () => {
			respond({
				segments: [
					{ speaker: "SPEAKER_1", start: 0, end: 2.5, text: " Bonjour " },
					{ speaker: "SPEAKER_2", start: 2.5, end: 4, text: "Salut" },
				],
				speakers: 2,
				language: "fr",
			})

			const out = await audio.SpeakerDiarization(
				args({ task: AUDIO_TASK.SPEAKER_DIARIZATION, data: "b64", params: { "max-speakers": 3 } }),
			)

			expect(body().params).toEqual({ max_speakers: 3 })
			expect(out).toEqual({
				diarization: {
					segments: [
						{ speaker: "SPEAKER_1", start: 0, end: 2.5, text: "Bonjour" },
						{ speaker: "SPEAKER_2", start: 2.5, end: 4, text: "Salut" },
					],
					speakers: 2,
					language: "fr",
				},
			})
		})
	})

	describe("Document", () => {
		const document = new Document()

		it("parsing: content, pages and table count", async () => {
			respond({ content: "# Title", pages: 1, tables: 0 })

			const out = await document.Parsing(
				args({ task: DOCUMENT_TASK.PARSING, data: "b64", params: { format: "markdown", "max-pages": 2 } }),
			)

			expect(body().params).toEqual({ format: "markdown", max_pages: 2 })
			expect(out).toEqual({ document: { content: "# Title", pages: 1, tables: 0 } })
		})

		it("table-extraction: list of tables", async () => {
			const table = { page: 1, columns: ["a", "b"], rows: [{ a: "1", b: "2" }] }
			respond([table])

			const out = await document.TableExtraction(args({ task: DOCUMENT_TASK.TABLE_EXTRACTION, data: "b64" }))

			expect(body().params).toEqual({})
			expect(out).toEqual({ tables: [table] })
		})

		it("rejects an unknown task", async () => {
			await expect(document.Run(args({ task: "translation", data: "b64" }))).rejects.toThrow(/Invalid document task/)
		})
	})

	describe("Data", () => {
		const data = new Data()

		it("ToNumber parses numbers written with a comma or spaces", () => {
			expect(ToNumber("1 234,5")).toBe(1234.5)
			expect(ToNumber(" 7 ")).toBe(7)
			expect(ToNumber(3)).toBe(3)
			expect(ToNumber("")).toBeNull()
			expect(ToNumber("abc")).toBeNull()
			expect(ToNumber(null)).toBeNull()
			expect(ToNumber(Number.NaN)).toBeNull()
		})

		it("ToSeries accepts arrays, JSON strings and delimited strings", () => {
			expect(ToSeries([1, "2", null])).toEqual([1, 2, null])
			expect(ToSeries("[1, 2, 3]")).toEqual([1, 2, 3])
			expect(ToSeries("1;2;3")).toEqual([1, 2, 3])
			expect(() => ToSeries("[1, 2")).toThrow()
			expect(() => ToSeries(5)).toThrow()
		})

		it("anomaly-detection: every row in one request, numbers parsed", async () => {
			respond([{ score: 0.1, outlier: false }, { score: 0.9, outlier: true }, null])
			const params = { contamination: 0.1 }

			const out = await data.AnomalyDetection([
				args({ task: DATA_TASK.ANOMALY_DETECTION, data: "10", params }),
				args({ task: DATA_TASK.ANOMALY_DETECTION, data: "1 000", params }),
				args({ task: DATA_TASK.ANOMALY_DETECTION, data: "", params }),
			])

			expect(body()).toEqual({ input_data: [10, 1000, null], params: { contamination: 0.1 } })
			expect(out).toEqual([
				{ anomaly: { score: 0.1, outlier: false } },
				{ anomaly: { score: 0.9, outlier: true } },
				{ anomaly: null },
			])
		})

		it("forecasting: series wrapped in a list, horizon required", async () => {
			respond([{ values: [4, 5], quantiles: { "0.1": [3, 4], "0.9": [5, 6] } }])

			const out = await data.Forecasting([
				args({ task: DATA_TASK.FORECASTING, data: "[1, 2, 3]", params: { horizon: 2 } }),
			])

			expect(body()).toEqual({ input_data: [[1, 2, 3]], params: { horizon: 2 } })
			expect(out).toEqual([{ forecast: { values: [4, 5], quantiles: { "0.1": [3, 4], "0.9": [5, 6] } } }])
			await expect(data.Forecasting([args({ task: DATA_TASK.FORECASTING, data: [1, 2] })])).rejects.toThrow()
		})

		it("column-type-detection: column type copied on every row", async () => {
			const column = { type: "email", score: 0.98, coverage: 1 }
			respond({
				column,
				values: [
					{ type: "email", score: 1 },
					{ type: "email", score: 1 },
				],
			})

			const out = await data.ColumnTypeDetection([
				args({ task: DATA_TASK.COLUMN_TYPE_DETECTION, data: "a@b.fr" }),
				args({ task: DATA_TASK.COLUMN_TYPE_DETECTION, data: "c@d.com" }),
			])

			expect(out).toEqual([
				{ column, value: { type: "email", score: 1 } },
				{ column, value: { type: "email", score: 1 } },
			])
		})

		it.each([
			DATA_TASK.ANOMALY_DETECTION,
			DATA_TASK.COLUMN_TYPE_DETECTION,
		])("Run rejects the table-level task %s on a single row", async (task) => {
			await expect(data.Run(args({ task, data: "1" }))).rejects.toThrow(/all the rows/)
			expect(spyAxios).not.toHaveBeenCalled()
		})
	})
})
