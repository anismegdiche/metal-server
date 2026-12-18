"""Static checks for pinned AI model artifacts (stdlib unittest, no network).

Run from this directory with: python -m unittest -v test_model_pins
"""

import os
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[2]
SKIP_DIRS = {".git", "node_modules", ".nuxt", ".yarn", "dist", "build", "data", ".cache"}
SCANNED_SUFFIXES = {".ts", ".vue", ".yml", ".yaml", ".md", ".py", ".rest"}

# Dockerfile -> revision used for its HuggingFace weights.
HF_DOCKERFILES = {
    "audio/audio-classification/Dockerfile": "441a7599c3b22107314dcbd9166621c5c83f2cc5",
    "data/forecasting/Dockerfile": "29ec3766d36d6f73f0696f85560a422f50e8498c",
    "image/image-classification/Dockerfile": "3f49326eb077187dfe1c2a2bb15fbd74e6ab91e3",
    "image/image-segmentation/Dockerfile": "489d5cd81a0b59fab9b7ea758d3548ebe99677da",
    "image/image-to-text/Dockerfile": "82a37760796d32b1411fe092ab5d4e227313294b",
    "image/object-detection/Dockerfile": "ac77a11ff0170a41b771c03264987f8ce2b0d753",
    "image/visual-question-answering/Dockerfile": "d0a1f6ab88522427a7ae76ceb6e1e1e7b68a1d08",
    "image/zero-shot-classification/Dockerfile": "8952a4eafcde3cb7ab46b1dd629b33f8784ca9c6",
    "model/gliner/Dockerfile": "1fcf13e85f4eef5394e1fcd406cf2ca9ea82351d",
    "model/sentence-transformers/Dockerfile": "e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
    "model/whisper/Dockerfile": "536b0662742c02347bc0e980a01041f333bce120",
    "ocr/handwriting/Dockerfile": "eaacaf452b06415df8f10bb6fad3a4c11e609406",
    "text/emotion-detection/Dockerfile": "0e1cd914e3d46199ed785853e12b57304e04178b",
    "text/question-answering/Dockerfile": "a5fab9908c8d856e8c583fd41ba6d92444e46477",
    "text/sentiment-analysis/Dockerfile": "eea032081f8d247b4303ef3565e7cec1b6f201c9",
    "text/structured-extraction/Dockerfile": "63e2e80c804d9c97f3f19a4aa25613e7beca83c9",
    "text/summarization/Dockerfile": "a4f8f3ea906ed274767e9906dbaede7531d660ff",
    "text/toxicity-detection/Dockerfile": "4d6c22e74ba2fdd26bc4f7238f50766b045a0d94",
    "text/translation/Dockerfile": "f8d333a098d19b4fd9a8b18f94170487ad3f821d",
    "text/zero-shot-classification-en/Dockerfile": "aa3ac24a77860a033c9e9a3aa90d5872722cb7bf",
    "text/zero-shot-classification-xx/Dockerfile": "0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b",
}

# Runtime loader -> revision it must pass to the HF library.
HF_LOADERS = {
    "audio/audio-classification/app.py": "441a7599c3b22107314dcbd9166621c5c83f2cc5",
    "data/forecasting/app.py": "29ec3766d36d6f73f0696f85560a422f50e8498c",
    "image/image-classification/app.py": "3f49326eb077187dfe1c2a2bb15fbd74e6ab91e3",
    "image/image-segmentation/app.py": "489d5cd81a0b59fab9b7ea758d3548ebe99677da",
    "image/image-to-text/app.py": "82a37760796d32b1411fe092ab5d4e227313294b",
    "image/object-detection/app.py": "ac77a11ff0170a41b771c03264987f8ce2b0d753",
    "image/visual-question-answering/app.py": "d0a1f6ab88522427a7ae76ceb6e1e1e7b68a1d08",
    "image/zero-shot-classification/app.py": "8952a4eafcde3cb7ab46b1dd629b33f8784ca9c6",
    "model/gliner/gliner_common.py": "1fcf13e85f4eef5394e1fcd406cf2ca9ea82351d",
    "ocr/handwriting/app.py": "eaacaf452b06415df8f10bb6fad3a4c11e609406",
    "text/emotion-detection/app.py": "0e1cd914e3d46199ed785853e12b57304e04178b",
    "text/few-shot-classification/app.py": "e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
    "text/question-answering/app.py": "a5fab9908c8d856e8c583fd41ba6d92444e46477",
    "text/sentiment-analysis/app.py": "eea032081f8d247b4303ef3565e7cec1b6f201c9",
    "text/similarity/app.py": "e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
    "text/structured-extraction/app.py": "63e2e80c804d9c97f3f19a4aa25613e7beca83c9",
    "text/summarization/app.py": "a4f8f3ea906ed274767e9906dbaede7531d660ff",
    "text/toxicity-detection/app.py": "4d6c22e74ba2fdd26bc4f7238f50766b045a0d94",
    "text/zero-shot-classification-en/app.py": "aa3ac24a77860a033c9e9a3aa90d5872722cb7bf",
    "text/zero-shot-classification-xx/app.py": "0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b",
}

SHA40 = re.compile(r"\b[0-9a-f]{40}\b")


class PinnedModels(unittest.TestCase):
    def test_hf_dockerfiles_pin_revision_at_build(self):
        for path, revision in HF_DOCKERFILES.items():
            with self.subTest(path=path):
                text = (ROOT / path).read_text(encoding="utf-8")
                self.assertIn(revision, text)
                self.assertIn(f"MODEL_REVISION={revision}", text)
                self.assertIn("revision=os.environ['MODEL_REVISION']", text)

    def test_hf_loaders_pin_revision_at_runtime(self):
        for path, revision in HF_LOADERS.items():
            with self.subTest(path=path):
                text = (ROOT / path).read_text(encoding="utf-8")
                self.assertIn(f'MODEL_REVISION = os.getenv("MODEL_REVISION", "{revision}")', text)
                self.assertTrue(
                    "revision=MODEL_REVISION" in text or 'pipeline_kwargs["revision"] = MODEL_REVISION' in text,
                    f"{path} does not pass MODEL_REVISION to its loader",
                )

    def test_gliner_backbone_and_probe_are_pinned(self):
        dockerfile = (ROOT / "model/gliner/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("BACKBONE_REVISION=a0484667b22365f84929a935b5e50a51f71f159d", dockerfile)
        downloader = (ROOT / "model/gliner/download_model.py").read_text(encoding="utf-8")
        self.assertEqual(downloader.count('"revision":'), 2)
        probe = (ROOT / "model/gliner/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("revision=os.environ['MODEL_REVISION']", probe)

    def test_whisper_uses_commit_pinned_snapshot_and_local_path(self):
        dockerfile = (ROOT / "model/whisper/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("MODEL_ID=Systran/faster-whisper-small", dockerfile)
        self.assertIn("revision=os.environ['MODEL_REVISION']", dockerfile)
        self.assertIn("WhisperModel(os.environ['MODEL_PATH']", dockerfile)
        self.assertNotIn("MODEL_SIZE", dockerfile)
        for path in (
            "audio/automatic-speech-recognition/app.py",
            "audio/speaker-diarization/app.py",
        ):
            self.assertNotIn("MODEL_SIZE", (ROOT / path).read_text(encoding="utf-8"))

    def test_speaker_encoder_revision_is_pinned_at_build_and_load(self):
        dockerfile = (ROOT / "audio/speaker-diarization/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("SPEAKER_MODEL_REVISION=0f99f2d0ebe89ac095bcc5903c4dd8f72b367286", dockerfile)
        self.assertIn("FetchConfig(revision=os.environ['SPEAKER_MODEL_REVISION'])", dockerfile)
        app = (ROOT / "audio/speaker-diarization/app.py").read_text(encoding="utf-8")
        self.assertIn('SPEAKER_MODEL_REVISION = os.getenv("SPEAKER_MODEL_REVISION", "0f99f2d0ebe89ac095bcc5903c4dd8f72b367286")', app)
        self.assertIn("fetch_config=FetchConfig(revision=SPEAKER_MODEL_REVISION)", app)

    def test_non_hf_artifacts_are_pinned(self):
        lid_bin = (ROOT / "text/language-detection/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("7e69ec5451bc261cc7844e49e4792a85d7f09c06789ec800fc4a44aec362764e", lid_bin)
        self.assertIn("sha256sum -c", lid_bin)
        lid_ftz = (ROOT / "text/keyword-extraction/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("8f3472cfe8738a7b6099e8e999c3cbfaae0dcd15696aac7d7738a8039db603e83", lid_ftz)
        self.assertIn("sha256sum -c", lid_ftz)
        yunet = (ROOT / "image/anonymization/Dockerfile").read_text(encoding="utf-8")
        self.assertIn("f12e12798e8314f7c074a6656816c048dcc95b7a", yunet)
        self.assertIn("8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4", yunet)
        self.assertIn("sha256sum -c", yunet)
        docling = (ROOT / "model/docling/requirements.txt").read_text(encoding="utf-8")
        self.assertIn("docling[rapidocr]==2.158.0", docling)

    def test_every_revision_is_a_full_commit_sha(self):
        for group in (HF_DOCKERFILES, HF_LOADERS):
            for path, revision in group.items():
                with self.subTest(path=path):
                    self.assertIsNotNone(SHA40.fullmatch(revision))

    def _assert_no_references(self, forbidden):
        self_file = Path(__file__).resolve()
        for current, dirnames, filenames in os.walk(REPO):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            if Path(current).parts[-2:] == (".dev", "discussions"):
                dirnames[:] = []
                continue
            for filename in filenames:
                path = Path(current) / filename
                if path.resolve() == self_file:
                    continue
                if path.suffix not in SCANNED_SUFFIXES and filename != "Dockerfile":
                    continue
                try:
                    text = path.read_text(encoding="utf-8")
                except UnicodeDecodeError:
                    continue
                for needle in forbidden:
                    self.assertNotIn(needle, text, f"{path} still references {needle}")

    def test_embedding_task_removed(self):
        self._assert_no_references(("text-embedding", "task: embedding", "TEXT_TASK.EMBEDDING", "text/embedding"))

    def test_ner_task_removed(self):
        self._assert_no_references(
            ("text-ner", "text/ner", "task: ner", "TEXT_TASK.NER", "run-text-ner", "wikineural")
        )


if __name__ == "__main__":
    unittest.main()
