"""
Service tests for the question-answering-xx worker (stdlib unittest, no model download).

Run inside the built image with the service directory mounted:

    docker run --rm -v "$PWD/.docker/ai-engines/services/text/question-answering-xx:/srv" \
        -w /srv ai-engines-text-question-answering-xx:latest python -m unittest -v test_app

The pipeline is faked: these tests cover normalization, the answer shape, batching
order and per-item errors, never model quality (that is docs/perf/qa-bakeoff.md).
"""

from __future__ import annotations

import asyncio
import unittest
from typing import Any, Dict, List, Optional

from fastapi import HTTPException

import app as qa


class FakePipeline:
    """Answers ` a<len(context)>` with a leading space, in input order."""

    def __init__(self, fail_batch: bool = False, fail_contains: Optional[str] = None) -> None:
        self.calls: List[Dict[str, Any]] = []
        self.fail_batch = fail_batch
        self.fail_contains = fail_contains

    def __call__(self, question: Any = None, context: Any = None, **kwargs: Any) -> Any:
        batched = isinstance(question, list) or isinstance(context, list)
        questions = question if isinstance(question, list) else [question]
        contexts = context if isinstance(context, list) else [context]
        self.calls.append({"questions": questions, "contexts": contexts, "kwargs": kwargs})
        if self.fail_batch and len(contexts) > 1:
            raise RuntimeError("batch exploded")
        if self.fail_contains and any(self.fail_contains in c for c in contexts):
            raise RuntimeError("bad context")
        answers = [{"answer": f" a{len(c)}", "score": 0.5, "start": 1, "end": 1 + len(f" a{len(c)}")} for c in contexts]
        return answers if batched else answers[0]


class NormalizeTests(unittest.TestCase):
    def params(self, **kwargs: Any) -> qa.QuestionAnsweringParams:
        return qa.QuestionAnsweringParams(**kwargs)

    def test_legacy_string_uses_shared_question(self) -> None:
        entries = qa._normalize(["first", "second"], self.params(question="  Why?  "))
        self.assertEqual(entries, [("Why?", "first"), ("Why?", "second")])

    def test_pairs_carry_their_own_question(self) -> None:
        entries = qa._normalize(
            [{"question": "What?", "context": "ctx"}, {"question": "Who?", "context": [1]}],
            self.params(question="unused"),
        )
        self.assertEqual(entries[0], ("What?", "ctx"))
        self.assertIn("error", entries[1])

    def test_single_pair_is_one_entry(self) -> None:
        self.assertEqual(
            qa._normalize({"question": "What?", "context": "ctx"}, self.params()),
            [("What?", "ctx")],
        )

    def test_bad_items_fail_alone(self) -> None:
        entries = qa._normalize(
            [
                {"question": "What?", "context": ""},
                {"question": "", "context": "ctx"},
                "ok",
                42,
                {"question": "What?", "context": "a" * (qa.MAX_CONTEXT_CHARS + 1)},
                {"question": "What?", "context": "kept"},
            ],
            self.params(question="shared"),
        )
        self.assertIn("'context' cannot be empty", entries[0]["error"])
        self.assertIn("'question' is required", entries[1]["error"])
        self.assertEqual(entries[2], ("shared", "ok"))
        self.assertIn("unsupported input item: int", entries[3]["error"])
        self.assertIn("limit is", entries[4]["error"])
        self.assertEqual(entries[5], ("What?", "kept"))


class AnswerTests(unittest.TestCase):
    def test_text_is_trimmed_and_offsets_follow(self) -> None:
        context = "The order arrived on 7 March 2025."
        answer = qa._answer({"answer": " 7 March 2025 ", "score": 0.8, "start": 20, "end": 34}, 0.0)
        self.assertEqual(answer["text"], "7 March 2025")
        self.assertEqual(context[answer["start"] : answer["end"]], answer["text"])
        self.assertAlmostEqual(answer["score"], 0.8)
        self.assertTrue(answer["found"])

    def test_low_score_is_not_found(self) -> None:
        answer = qa._answer({"answer": " maybe", "score": 0.2, "start": 4, "end": 10}, 0.5)
        self.assertEqual(
            answer,
            {"text": "", "score": 0.2, "start": 0, "end": 0, "found": False},
        )

    def test_score_at_threshold_is_found(self) -> None:
        self.assertTrue(qa._answer({"answer": " yes", "score": 0.5, "start": 0, "end": 4}, 0.5)["found"])

    def test_no_answer_shape(self) -> None:
        self.assertEqual(
            qa._answer({"answer": "", "score": 0.99, "start": 0, "end": 0}, 0.0),
            {"text": "", "score": 0.99, "start": 0, "end": 0, "found": False},
        )

    def test_blank_span_is_not_found(self) -> None:
        self.assertFalse(qa._answer({"answer": "   ", "score": 0.9, "start": 3, "end": 6}, 0.0)["found"])


class InferTests(unittest.TestCase):
    def setUp(self) -> None:
        self._original = qa.load_qa_pipeline

    def tearDown(self) -> None:
        qa.load_qa_pipeline = self._original

    def test_batched_call_keeps_input_order(self) -> None:
        pipe = FakePipeline()
        qa.load_qa_pipeline = lambda: pipe
        results = qa._infer([("q", "aaaaaa"), ("q", "aa"), ("q", "aaaa")], 0.0)
        self.assertEqual([r["text"] for r in results], ["a6", "a2", "a4"])
        self.assertEqual(len(pipe.calls), 1)
        self.assertEqual([len(c) for c in pipe.calls[0]["contexts"]], [2, 4, 6])
        self.assertTrue(pipe.calls[0]["kwargs"]["handle_impossible_answer"])
        self.assertEqual(pipe.calls[0]["kwargs"]["max_seq_len"], qa.MAX_SEQ_LEN)
        self.assertEqual(pipe.calls[0]["kwargs"]["doc_stride"], qa.DOC_STRIDE)

    def test_error_entries_pass_through_without_inference(self) -> None:
        pipe = FakePipeline()
        qa.load_qa_pipeline = lambda: pipe
        results = qa._infer([{"error": "nope"}, ("q", "aa")], 0.0)
        self.assertEqual(results[0], {"error": "nope"})
        self.assertEqual(results[1]["text"], "a2")
        self.assertEqual(pipe.calls[0]["contexts"], ["aa"])

    def test_only_errors_skips_inference(self) -> None:
        pipe = FakePipeline()
        qa.load_qa_pipeline = lambda: pipe
        self.assertEqual(qa._infer([{"error": "nope"}], 0.0), [{"error": "nope"}])
        self.assertEqual(pipe.calls, [])

    def test_batch_failure_falls_back_to_single_calls(self) -> None:
        pipe = FakePipeline(fail_batch=True)
        qa.load_qa_pipeline = lambda: pipe
        results = qa._infer([("q", "aa"), ("q", "aaaa")], 0.0)
        self.assertEqual([r["text"] for r in results], ["a2", "a4"])
        self.assertEqual([len(c["contexts"]) for c in pipe.calls], [2, 1, 1])


class EndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        qa.app.state.ready = True
        self._original = qa.load_qa_pipeline
        qa.load_qa_pipeline = lambda: FakePipeline()

    def tearDown(self) -> None:
        qa.load_qa_pipeline = self._original

    def run_body(self, body: Dict[str, Any]) -> Any:
        return asyncio.run(qa.run_qa(body)).result

    def test_string_input_returns_one_object(self) -> None:
        result = self.run_body({"input_data": "aaaa", "params": {"question": "What?"}})
        self.assertEqual(result["text"], "a4")
        self.assertTrue(result["found"])

    def test_list_input_returns_one_object_per_item(self) -> None:
        result = self.run_body(
            {
                "input_data": [
                    {"question": "What?", "context": "aa"},
                    {"question": "What?", "context": ""},
                    {"question": "What?", "context": "aaaaaa"},
                ]
            }
        )
        self.assertIsInstance(result, list)
        self.assertEqual(len(result), 3)
        self.assertEqual(result[0]["text"], "a2")
        self.assertIn("error", result[1])
        self.assertEqual(result[2]["text"], "a6")

    def test_min_score_reaches_inference(self) -> None:
        pipe = FakePipeline()
        qa.load_qa_pipeline = lambda: pipe
        result = self.run_body(
            {"input_data": "aaaa", "params": {"question": "What?", "min-score": 0.9}}
        )
        self.assertFalse(result["found"])
        self.assertEqual(result["text"], "")

    def test_min_score_is_validated(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            self.run_body({"input_data": "aaaa", "params": {"question": "What?", "min-score": 1.5}})
        self.assertEqual(raised.exception.status_code, 422)

    def test_unsupported_input_reports_an_item_error(self) -> None:
        self.assertIn("unsupported input item: int", self.run_body({"input_data": 42})["error"])

    def test_empty_list_is_a_bad_request(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            self.run_body({"input_data": [], "params": {"question": "What?"}})
        self.assertEqual(raised.exception.status_code, 400)

    def test_not_ready_is_a_503(self) -> None:
        qa.app.state.ready = False
        try:
            with self.assertRaises(HTTPException) as raised:
                self.run_body({"input_data": "aaaa", "params": {"question": "What?"}})
            self.assertEqual(raised.exception.status_code, 503)
        finally:
            qa.app.state.ready = True


if __name__ == "__main__":
    unittest.main()
