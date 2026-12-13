/** biome-ignore-all lint/suspicious/noExplicitAny: !+ */

import axios, { type AxiosResponse } from "axios"
import type { TAiArguments } from "../../@types"
import { TEXT_KEYWORD_EXTRACTION_ISO, TEXT_LANGUAGE_DETECTION_ISO } from "../../consts/TEXT"
import { Text } from "../Text"

const spyAxios = vi.spyOn(axios, "post")

const text = new Text()

describe("Text", () => {
	beforeEach(() => {
		spyAxios.mockClear()
	})

	// Text tasks
	describe("EmotionDetection", () => {
		it("should detect emotion", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							[
								{
									label: "joy",
									score: "0.9658117294311523",
								},
								{
									label: "surprise",
									score: "0.02311941795051098",
								},
								{
									label: "neutral",
									score: "0.006501524709165096",
								},
								{
									label: "anger",
									score: "0.0017172531224787235",
								},
								{
									label: "sadness",
									score: "0.0012625681702047586",
								},
							],
						],
					},
				})
			})

			const result = await text.EmotionDetection(<TAiArguments>{
				data: "I'm not confident with this project!",
				params: {
					top: 10,
				},
			})

			expect(result).toEqual({
				emotion: expect.objectContaining({
					joy: expect.any(Number),
					surprise: expect.any(Number),
					neutral: expect.any(Number),
					anger: expect.any(Number),
					sadness: expect.any(Number),
					fear: expect.any(Number),
					disgust: expect.any(Number),
				}),
			})
		})
	})

	describe("KeywordExtraction", () => {
		it("should extract keywords", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [["cedric", "englishman", "mamma", "blue eyes", "long mustache"]],
					},
				})
			})

			const result = await text.KeywordExtraction(<TAiArguments>{
				data:
					"Title: The Importance of Testing\r\rTesting plays a critical role in many aspects of life, from education and technology to medicine and product development. At its core, testing is a method of evaluating performance, reliability, or understanding. It helps ensure that systems, individuals, or products meet specific standards and function as intended.\r\rIn education, testing allows teachers to assess students’ knowledge and identify areas that need improvement. It provides feedback for both learners and educators, helping to guide instruction and learning strategies.\r\rIn technology, testing is essential for building reliable software and hardware. Before a product is released, it undergoes various stages of testing—such as unit testing, integration testing, and user acceptance testing—to catch bugs and improve performance.\r\rIn the medical field, testing is crucial for diagnosing diseases, monitoring patient health, and determining the effectiveness of treatments. Accurate testing can save lives and prevent the spread of illnesses.\r\rOverall, testing is not just about finding faults—it's about improvement, validation, and progress. Whether in classrooms, laboratories, or development teams, testing helps us move forward with confidence.",
			})

			expect(result).toEqual({
				keywords: expect.arrayContaining([expect.any(String)]),
			})
			// no `top`/`lang` -> null so the service applies its defaults (5, per-text detection)
			expect(spyAxios).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({ params: { top_k: null, lang: null } }),
				expect.anything(),
			)
		})

		it("should forward params.top as top_k", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [["testing", "medical field", "product development", "unit testing", "software"]],
					},
				})
			})

			const result = await text.KeywordExtraction(<TAiArguments>{
				data: "Testing plays a critical role in medicine and product development.",
				params: { top: 10 },
			})

			expect(result).toEqual({
				keywords: ["testing", "medical field", "product development", "unit testing", "software"],
			})
			expect(spyAxios).toHaveBeenCalledWith(
				expect.stringContaining("run"),
				{
					input_data: "Testing plays a critical role in medicine and product development.",
					params: { top_k: 10, lang: null },
				},
				expect.anything(),
			)
		})

		it.each([
			[TEXT_KEYWORD_EXTRACTION_ISO.FR, "fr"],
			[TEXT_KEYWORD_EXTRACTION_ISO.EN, "en"],
			// the service maps "cs" to YAKE's "cz"
			[TEXT_KEYWORD_EXTRACTION_ISO.CS, "cs"],
			[TEXT_KEYWORD_EXTRACTION_ISO.ZH, "zh"],
			// no YAKE stopword list: forwarded anyway, the service falls back to detection
			[TEXT_KEYWORD_EXTRACTION_ISO.KO, "ko"],
			[TEXT_KEYWORD_EXTRACTION_ISO.ARZ, "arz"],
		])("should convert params.lang %s to the service code %s", async (lang, yake) => {
			spyAxios.mockImplementationOnce(() => Promise.resolve({ data: { result: [["mot-clé"]] } }))

			await text.KeywordExtraction(<TAiArguments>{ data: "Un texte.", params: { lang } })

			expect(spyAxios).toHaveBeenCalledWith(
				expect.any(String),
				{ input_data: "Un texte.", params: { top_k: null, lang: yake } },
				expect.anything(),
			)
		})

		it("should reject when data is missing", async () => {
			await expect(text.KeywordExtraction(<TAiArguments>{ params: { top: 10 } })).rejects.toThrow()
			expect(spyAxios).not.toHaveBeenCalled()
		})
	})

	describe("LanguageDetection", () => {
		it("should detect language", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								label: "de",
								score: "0.9953383207321167",
							},
						],
					},
				})
			})

			const result = await text.LanguageDetection(<TAiArguments>{
				data: "Hallo, wie geht es dir?",
			})

			expect(result).toEqual({
				language: {
					code: expect.stringMatching(new RegExp(`^(${Object.values(TEXT_LANGUAGE_DETECTION_ISO).join("|")})$`)),
					score: expect.any(Number),
				},
			})
		})
	})

	describe("QuestionAnswering", () => {
		it("should answer questions", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: {
							answer: "Paris",
							score: 0.998,
							start: 0,
							end: 5,
						},
					},
				})
			})

			const result = await text.QuestionAnswering(<TAiArguments>{
				data: "Paris is the capital of France. It is known for its beautiful architecture and rich history.",
				params: {
					question: "What is the capital of France?",
				},
			})

			expect(result).toEqual(
				expect.objectContaining({
					answer: {
						text: expect.any(String),
						score: expect.any(Number),
						start: expect.any(Number),
						end: expect.any(Number),
					},
				}),
			)
		})
	})

	describe("Similarity", () => {
		it("should compute similarity", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								sentence1: "That is a happy person",
								sentence2: "That is a very happy person",
								similarity: "0.942915141582489",
								rank: "1",
							},
							{
								sentence1: "That is a happy person",
								sentence2: "That is a happy dog",
								similarity: "0.6945775151252747",
								rank: "2",
							},
							{
								sentence1: "That is a happy person",
								sentence2: "Today is a sunny day",
								similarity: "0.2568761706352234",
								rank: "3",
							},
						],
					},
				})
			})

			const result = await text.Similarity(<TAiArguments>{
				data: "That is a happy person",
				params: {
					sentences: ["That is a happy dog", "That is a very happy person", "Today is a sunny day"],
				},
			})

			expect(result).toEqual({
				similarity: expect.arrayContaining([
					expect.objectContaining({
						sentence: expect.any(String),
						score: expect.any(Number),
						rank: expect.any(Number),
					}),
				]),
			})
			// no threshold -> no `match`
			const { similarity } = result as { similarity: Record<string, unknown>[] }
			for (const item of similarity) expect(item).not.toHaveProperty("match")
			expect(spyAxios).toHaveBeenCalledWith(
				expect.any(String),
				{
					input_data: {
						source_sentence: "That is a happy person",
						sentences: ["That is a happy dog", "That is a very happy person", "Today is a sunny day"],
					},
				},
				expect.anything(),
			)
		})

		it("should flag matches with params.threshold (paraphrase detection)", async () => {
			spyAxios.mockImplementationOnce(() =>
				Promise.resolve({
					data: {
						result: [
							{ sentence1: "Le chat dort", sentence2: "The cat is sleeping", similarity: 0.95, rank: 1 },
							{ sentence1: "Le chat dort", sentence2: "Il pleut", similarity: 0.8, rank: 2 },
							{ sentence1: "Le chat dort", sentence2: "Stock prices", similarity: -0.07, rank: 3 },
						],
					},
				}),
			)

			const result = await text.Similarity(<TAiArguments>{
				data: "Le chat dort",
				params: { sentences: ["The cat is sleeping", "Il pleut", "Stock prices"], threshold: 0.8 },
			})

			expect(result).toEqual({
				similarity: [
					{ sentence: "The cat is sleeping", score: 0.95, rank: 1, match: true },
					// boundary: score equal to the threshold matches
					{ sentence: "Il pleut", score: 0.8, rank: 2, match: true },
					// negative cosine is clamped to 0
					{ sentence: "Stock prices", score: 0, rank: 3, match: false },
				],
			})
		})

		it("should reject when params.sentences is missing", async () => {
			await expect(text.Similarity(<TAiArguments>{ data: "Le chat dort", params: {} })).rejects.toThrow()
			expect(spyAxios).not.toHaveBeenCalled()
		})
	})

	describe("SentimentAnalysis", () => {
		it("should perform sentiment analysis", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								label: "Positive",
								score: 0.6533908843994141,
							},
						],
					},
				})
			})

			const result = await text.SentimentAnalysis(<TAiArguments>{
				data: "I love using this service!",
			})

			expect(result).toEqual({
				sentiment: {
					label: expect.stringMatching(
						new RegExp(`^(${["very negative", "negative", "neutral", "positive", "very positive"].join("|")})$`),
					),
					score: expect.any(Number),
				},
			})
		})
	})

	describe("Summarization", () => {
		it("should summarize text", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								summary_text:
									"AI is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans.",
							},
						],
					},
				})
			})

			const result = await text.Summarization(<TAiArguments>{
				data:
					"Artificial intelligence is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans. AI research has been defined as the field of study of intelligent agents, which refers to any system that perceives its environment and takes actions that maximize its chance of achieving its goals.",
				params: {
					"min-length": 10,
					"max-length": 20,
				},
			})

			expect(result).toEqual({
				summary: {
					text: expect.any(String),
				},
			})
		})
	})

	describe("Ner", () => {
		it("should perform ner", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							[
								{
									entity_group: "PER",
									score: 0.7927860021591187,
									word: "John",
									start: 11,
									end: 15,
								},
								{
									entity_group: "ORG",
									score: 0.9791768193244934,
									word: "Google",
									start: 30,
									end: 36,
								},
								{
									entity_group: "LOC",
									score: 0.9997129440307617,
									word: "New York",
									start: 40,
									end: 48,
								},
							],
						],
					},
				})
			})

			const result = await text.Ner(<TAiArguments>{
				data: "My name is John and I work at Google in New York.",
				params: { grouped: true },
			})

			expect(result).toEqual({
				entities: expect.arrayContaining([
					expect.objectContaining({
						group: expect.any(String),
						score: expect.any(Number),
						word: expect.any(String),
						start: expect.any(Number),
						end: expect.any(Number),
					}),
				]),
			})
		})
	})

	describe("ToxicityDetection", () => {
		it("should perform toxicity detection", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							[
								{
									label: "toxic",
									score: "0.9961523413658142",
								},
								{
									label: "obscene",
									score: "0.9740362763404846",
								},
								{
									label: "insult",
									score: "0.9055920839309692",
								},
								{
									label: "threat",
									score: "0.7695426940917969",
								},
								{
									label: "severe_toxic",
									score: "0.7240217924118042",
								},
								{
									label: "identity_hate",
									score: "0.08210677653551102",
								},
							],
						],
					},
				})
			})

			const result = await text.ToxicityDetection(<TAiArguments>{
				data: "you bastard, i hate you so much!are you fucked up! i will kill you",
				params: {
					top: 10,
				},
			})

			expect(result).toEqual({
				toxicity: {
					identity_hate: expect.any(Number),
					insult: expect.any(Number),
					obscene: expect.any(Number),
					severe_toxic: expect.any(Number),
					threat: expect.any(Number),
					toxic: expect.any(Number),
				},
			})
		})
	})

	describe("Translation", () => {
		it("should translate text", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								translation_text: "مرحباً، كيف حالك؟",
								src_lang: "eng_Latn",
								tgt_lang: "arb_Arab",
							},
							{
								translation_text: "أنا بخير، شكراً!",
								src_lang: "eng_Latn",
								tgt_lang: "arb_Arab",
							},
						],
					},
				})
			})

			const result = await text.Translation(<TAiArguments>{
				data: ["Hello, how are you?", "I am fine, thank you!"],
				params: {
					source: "en_EN",
					target: "ar_AR",
				},
			})

			expect(result).toEqual({
				translation: {
					text: expect.any(String),
					source: expect.stringMatching(new RegExp(`^(${Object.values(TEXT_LANGUAGE_DETECTION_ISO).join("|")})$`)),
					target: expect.stringMatching(new RegExp(`^(${Object.values(TEXT_LANGUAGE_DETECTION_ISO).join("|")})$`)),
				},
			})
		})
	})

	describe("ZeroShotClassification", () => {
		it("should perform zero-shot classification", async () => {
			spyAxios.mockImplementationOnce(() => {
				return Promise.resolve({
					data: {
						result: [
							{
								sequence: "I have a problem with my order",
								labels: ["billing", "refund", "technical support"],
								scores: [0.8, 0.15, 0.05],
							},
						],
					},
					status: 200,
					statusText: "OK",
					headers: {},
					config: {},
				} as AxiosResponse<any>)
			})

			const result = await text.ZeroShotClassification(<TAiArguments>{
				data: "I have a problem with my order",
				params: {
					labels: ["refund", "technical support", "billing"],
					"classification-type": "single-label",
				},
			})

			expect(spyAxios).toHaveBeenCalledWith(
				expect.any(String),
				{
					input_data: "I have a problem with my order",
					params: {
						candidate_labels: ["refund", "technical support", "billing"],
						classification_type: "single-label",
					},
				},
				expect.anything(),
			)
			expect(result).toEqual({
				zeroshot: {
					billing: 0.8,
					refund: 0.15,
					"technical support": 0.05,
				},
			})
		})
	})
})
