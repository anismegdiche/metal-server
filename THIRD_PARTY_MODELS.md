# Third-Party AI Models

This document lists third-party models/artifacts shipped or referenced by Metal's AI engine Docker images. It is the source of truth for license review.

**Project licensing context (important):** this project is open source now and may become a paid/commercial product later. Every default model must therefore allow commercial use and redistribution under terms compatible with that path. Non-commercial (`CC-BY-NC*`) and no-license models must not be used as defaults. Share-alike/data-source obligations must be documented.

Status legend: ✅ commercial-use OK (with noted obligations) · ⚠️ commercial-use allowed but has obligations/risk to review · ❌ not acceptable as a default for this project.

## Text engine (default images)

| Task / service | Model or artifact | Pinned revision / digest | Upstream source | License (verified) | Status | Notes / obligations |
|---|---|---|---|---|---|---|
| `emotion-detection-en` | `bhadresh-savani/distilbert-base-uncased-emotion` | `98864ce5bb9cb58a41e882e62f1d8e55173b5ac6` | https://huggingface.co/bhadresh-savani/distilbert-base-uncased-emotion | Apache-2.0 (HF `license: apache-2.0`; model card) | ✅ | Replaced `j-hartmann/emotion-english-distilroberta-base` (no license declared). English-only, 6 labels: sadness/joy/love/anger/fear/surprise. |
| `keyword-extraction-xx` (language-id helper) | fastText `lid.176.ftz` (compressed) | SHA256 `8f3472cfe8738a7b6099e8e999c3cbfae0dcd15696aac7d7738a8039db603e83` (pinned in Dockerfile) | https://fasttext.cc/docs/en/language-identification.html (download: https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz) | CC-BY-SA-3.0 (fastText docs: “models distributed under the Creative Commons Attribution-Share-Alike License 3.0”) | ⚠️ | Commercial use is allowed, but **share-alike applies to adaptations** and attribution is required. Do **not** substitute the HF mirror `facebook/fasttext-language-identification` (CC-BY-NC-4.0, non-commercial). |
| `language-detection-xx` | fastText `lid.176.bin` | SHA256 `e613bda316ecb4f5e2d2b8e81bf9ef8d5f065c5e6d2fcd28c4e5ebc30f03f7d0` is NOT pinned in-repo text; binary is pinned by the Docker build URL source + should be pinned by digest in a follow-up hardening pass. Current source: https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.bin | https://fasttext.cc/docs/en/language-identification.html | CC-BY-SA-3.0 (fastText docs) | ⚠️ | Same as above. Commercial use allowed with SA/attribution obligations. Do **not** substitute HF `facebook/fasttext-language-identification` (CC-BY-NC-4.0). Pin the downloaded artifact by SHA256. |
| `question-answering-xx` | `deepset/xlm-roberta-base-squad2` | `a5fab9908c8d856e8c583fd41ba6d92444e46477` | https://huggingface.co/deepset/xlm-roberta-base-squad2 | CC-BY-4.0 (HF license tag/card) | ✅ | Attribution required. Commercial use allowed. |
| `similarity-xx` / `few-shot-classification-xx` / (future `embedding`) | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | `e8f8c211226b894fcb81acc59f3b34ba3efd5f42` | https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 | Apache-2.0 (HF license tag/card) | ✅ | Commercial use allowed. |
| `sentiment-analysis-xx` | `lxyuan/distilbert-base-multilingual-cased-sentiments-student` | `cf991100d706c13c0a080c097134c05b7f436c45` | https://huggingface.co/lxyuan/distilbert-base-multilingual-cased-sentiments-student | Apache-2.0 (HF license tag/card) | ✅ | Replaced `tabularisai/multilingual-sentiment-analysis` (CC-BY-NC-4.0, non-commercial). Distilled student; labels are `positive`/`neutral`/`negative` (3-class), multilingual. |
| `summarization-en` | `sshleifer/distilbart-cnn-12-6` | `a4f8f3ea906ed274767e9906dbaede7531d660ff` | https://huggingface.co/sshleifer/distilbart-cnn-12-6 | Apache-2.0 (HF license tag/card) | ✅ | English-focused summarization model. |
| `toxicity-detection-en` | `unitary/toxic-bert` | `4d6c22e74ba2fdd26bc4f7238f50766b045a0d94` | https://huggingface.co/unitary/toxic-bert | Apache-2.0 (HF license tag/card) | ✅ | English/Jigsaw-trained toxicity classifier; labels/coverage limits should be documented. |
| `translation-xx` | `facebook/m2m100_418M` | `55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636` | https://huggingface.co/facebook/m2m100_418M | MIT (HF license tag/card) | ✅ | Replaced `facebook/nllb-200-distilled-600M` (CC-BY-NC-4.0, non-commercial; model card also states “not released for production deployment”). Converted to CTranslate2 int8 at build time. |
| `zero-shot-classification-xx` | `knowledgator/gliclass-multilang-mini` | `0bd888b6c3ef9fca5f0a9d407bddfbbc7623486b` | https://huggingface.co/knowledgator/gliclass-multilang-mini | Apache-2.0 (HF license tag/card) | ✅ | Commercial use allowed. |
| `zero-shot-classification-en` | `knowledgator/gliclass-base-v1.0` | `aa3ac24a77860a033c9e9a3aa90d5872722cb7bf` | https://huggingface.co/knowledgator/gliclass-base-v1.0 | Apache-2.0 (HF license tag/card) | ✅ | Commercial use allowed. |
| `pii-detection-xx` / `entity-extraction-xx` | `urchade/gliner_multi_pii-v1` | `1fcf13e85f4eef5394e1fcd406cf2ca9ea82351d` | https://huggingface.co/urchade/gliner_multi_pii-v1 | Apache-2.0 (HF license tag/card) | ✅ | Used by both PII and entity-extraction services. |
| `pii-detection-xx` / `entity-extraction-xx` (backbone) | `microsoft/mdeberta-v3-base` | `a0484667b22365f84929a935b5e50a51f71f159d` | https://huggingface.co/microsoft/mdeberta-v3-base | MIT (HF license tag/card) | ✅ | Backbone/tokenizer files used by GLiNER image. |
| `structured-extraction-xx` | `numind/NuExtract-1.5-tiny` | `63e2e80c804d9c97f3f19a4aa25613e7beca83c9` | https://huggingface.co/numind/NuExtract-1.5-tiny | MIT (HF license tag/card) | ✅ | Small extraction model; hallucination/ungrounded-value risk remains a product concern (handle via `verify`/docs). |
| `address-parsing-xx` (software) | `openvenues/libpostal` | Docker build uses `LIBPOSTAL_REF=master` (not pinned) | https://github.com/openvenues/libpostal | MIT (repository license) | ⚠️ | Pin `LIBPOSTAL_REF` to an immutable commit for reproducibility/supply-chain review. |
| `address-parsing-xx` (data) | libpostal data (built from OpenStreetMap/OpenAddresses and other sources during image build) | built at image build time | https://github.com/openvenues/libpostal | Mixed upstream data obligations (includes ODbL-sourced data such as OpenStreetMap-derived components) | ⚠️ | **Review data attribution/share-alike obligations before commercial distribution.** ODbL has share-alike requirements for derived databases; document/comply as applicable to your distribution model. |
| `value-normalization-xx` | No ML model (rule/code libraries) | Python package versions pinned by service requirements where applicable | PyPI packages: `dateparser`, `price-parser`, `number-parser`/equivalent, `quantulum3`, `pytz` | Package licenses (per package; verify before release) | ⚠️ | No model license, but verify each Python dependency license in the release SBOM. |

## Removed / replaced defaults (for audit trail)

| Former default | License / issue | Replacement |
|---|---|---|
| `j-hartmann/emotion-english-distilroberta-base` | No license declared on HF model card/API (unclear; default all-rights-reserved risk) | `bhadresh-savani/distilbert-base-uncased-emotion` (Apache-2.0) |
| `tabularisai/multilingual-sentiment-analysis` | CC-BY-NC-4.0 (non-commercial) | `lxyuan/distilbert-base-multilingual-cased-sentiments-student` (Apache-2.0) |
| `facebook/nllb-200-distilled-600M` | CC-BY-NC-4.0 (non-commercial); model card states “research model … not released for production deployment” | `facebook/m2m100_418M` (MIT) |
| `Babelscape/wikineural-multilingual-ner` (removed `ner` task) | CC-BY-NC-SA-4.0 (non-commercial + share-alike) | Task removed; entity extraction uses `urchade/gliner_multi_pii-v1` (Apache-2.0) |

## Verification method

- Verified on 2026-06-10 via Hugging Face model API (`https://huggingface.co/api/models/<id>`) and model card/raw README where available.
- For fastText language ID, verified via https://fasttext.cc/docs/en/language-identification.html (CC-BY-SA-3.0). The HF mirror `facebook/fasttext-language-identification` is CC-BY-NC-4.0 and must not be used.
- For libpostal, software license verified as MIT from upstream repository; data sources are mixed and require attribution/share-alike review.

## Release checklist

- [ ] Re-verify licenses before every model/version bump (HF license fields can change; README can disagree with tags).
- [ ] Keep model revisions/digests pinned.
- [ ] Do not ship models with `cc-by-nc*`, no-license, or unclear custom terms as defaults.
- [ ] Document attribution for CC-BY / CC-BY-SA artifacts in product notices.
- [ ] Review share-alike (CC-BY-SA, ODbL) obligations before commercial redistribution.
- [ ] Generate an SBOM for Python/package dependencies in Docker images.
