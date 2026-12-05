# Voice Dual-Pipeline Optimization & Safe Cached TTS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a production-safe, DID-gated dual pipeline for OmniRelay Voice AI that slashes TTS costs via disk-cached static audio without touching the live production baseline.

**Architecture:** A decorator pattern (`CachedTTSService`) wrapping Pipecat TTS with barge-in safe execution, vendor-namespaced cache keys, and automatic fail-open circuit breaking, activated exclusively on secondary test DID `08047283678` while production DID `08047283676` runs 100% existing baseline code.

**Tech Stack:** Python 3.12, Pipecat 1.16, Cartesia Sonic, Deepgram Nova-3, Exotel Telephony, Redis.

**Spec:** `voice_optimization_and_dual_pipeline_architecture.md` (v1.2.0)

---

## Global Constraints

* Production DID `08047283676` code path must remain 100% functional and unmodified in behavior.
* All async generator yields in `CachedTTSService` must survive `aclose()` without throwing `GeneratorExit`.
* All cache keys must include `vendor_id` (`cartesia`, `sarvam`) to prevent cross-vendor voice splicing.
* Telephony frames must strictly conform to Pipecat 1.16 `run_tts(text, context_id)` signature.
* Multi-tenant caller memory must be scoped by `org_id` to prevent cross-clinic clinical history leakage.

---

## Review Focus

* **Barge-in Generator Exit:** If a caller speaks while a cached phrase is playing, the consumer calls `aclose()`; the generator must terminate cleanly without throwing `RuntimeError: async generator ignored GeneratorExit`.
* **Vendor Stream Dropout:** If vendor synthesis fails mid-carrier split, exactly one `TTSStoppedFrame` must be emitted so downstream audio transports never hang.
* **Empty Prefix Handling:** Carrier templates without leading text (e.g. `('', ' slot is available')`) must not raise `TypeError: object of type 'NoneType' has no len()`.
* **Voice ID Alignment:** Test DID `08047283678` must use `voice_id: a0e99841-438c-4a64-b679-ae501e7d6091`, matching production.
* **Allow-list Durability:** Dynamic clinic configs loaded from Supabase must preserve `use_cached_tts` and `reply_style`.

---

### Task 1: Barge-in Safe `CachedTTSService` Core Decorator

**Files:**
- Create: `omnirelay-voice/pipeline/cached_tts.py`
- Test: `omnirelay-voice/tests/test_cached_tts_lifecycle.py`

- [ ] **Step 1: Write the failing test for `CachedTTSService` lifecycle and barge-in exit**
  Create `tests/test_cached_tts_lifecycle.py` testing:
  1. Complete whole-utterance cache hit emits `TTSAudioRawFrame` chunks.
  2. Carrier split emits prefix, live vendor middle, and suffix.
  3. Simulated vendor exception mid-split emits `TTSStoppedFrame` and does not crash.
  4. Interrupted consumption (`aclose()` after 2 frames) exits cleanly without `RuntimeError`.

- [ ] **Step 2: Run test to confirm it fails**
  Run `pytest tests/test_cached_tts_lifecycle.py` and verify failure.

- [ ] **Step 3: Implement `CachedTTSService`**
  Implement `pipeline/cached_tts.py`:
  - `run_tts(self, text: str, context_id: str)` signature matching Pipecat 1.16.
  - Read `push_start_frame` off `self._inner` to prevent frame duplication.
  - Implement sequential `failed` flag pattern for clean error recovery without illegal `yield` in `finally`.
  - Guard `pre_pcm` and `suf_pcm` against `None` values.

- [ ] **Step 4: Run test to confirm it passes**
  Run `pytest tests/test_cached_tts_lifecycle.py` and verify 100% pass.

- [ ] **Step 5: Commit Task 1**
  Commit as `feat(voice): implement barge-in safe CachedTTSService decorator`.

---

### Task 2: Vendor-Namespaced Cache Key & Static Phrase Registry

**Files:**
- Modify: `omnirelay-voice/cache/prompt_audio_cache.py`
- Create: `omnirelay-voice/pipeline/static_phrases.py`
- Modify: `omnirelay-voice/scripts/prerender_static_audio.py`
- Test: `omnirelay-voice/tests/test_prompt_cache_namespacing.py`

- [ ] **Step 1: Write test for vendor namespacing**
  Verify `_compute_key` incorporates `vendor_id`, and verify default `vendor_id="cartesia"` preserves backwards compatibility with existing test suites.

- [ ] **Step 2: Run test to verify failure**
  Run `pytest tests/test_prompt_cache_namespacing.py`.

- [ ] **Step 3: Implement vendor namespacing & phrase registry**
  - Update `cache/prompt_audio_cache.py` with `vendor_id: str = "cartesia"`.
  - Implement `pipeline/static_phrases.py` with Healthcare English (`en_in`) and Banglish (`banglish`) phrase dictionaries and carrier templates.
  - Update `scripts/prerender_static_audio.py` with `--vendor` argument (defaulting to `"cartesia"`).

- [ ] **Step 4: Run all cache tests and existing test suite**
  Run `pytest tests/test_prompt_cache_namespacing.py tests/test_multi_vertical.py`.

- [ ] **Step 5: Commit Task 2**
  Commit as `feat(voice): vendor-namespace prompt audio cache and static healthcare registry`.

---

### Task 3: Unflagged Baseline Defect Remediation

**Files:**
- Modify: `omnirelay-voice/pipeline/factory.py`
- Modify: `omnirelay-voice/server/caller_memory.py`
- Modify: `omnirelay-voice/tools/clinic_tools.py`
- Test: `omnirelay-voice/tests/test_baseline_remediation.py`

- [ ] **Step 1: Write tests for baseline fixes**
  Test:
  1. Deepgram settings contain `language="multi"`, `language_hint=["bn", "en"]`, `endpointing=300`, and `keyterm`.
  2. Caller memory storage key incorporates `org_id` (`f"caller:{org_id}:{norm_phone}"`).
  3. `check_doctor_availability` caps spoken output to 2 doctors maximum.

- [ ] **Step 2: Run test to confirm failures**
  Run `pytest tests/test_baseline_remediation.py`.

- [ ] **Step 3: Implement baseline fixes**
  - Update `factory.py` STT settings with multilingual hints while preserving endpointing and keyterms.
  - Update `caller_memory.py` to use `org_id` scoping.
  - Update `clinic_tools.py` to cap doctor list at 2.

- [ ] **Step 4: Run tests to confirm pass**
  Run `pytest tests/test_baseline_remediation.py`.

- [ ] **Step 5: Commit Task 3**
  Commit as `fix(voice): remediate baseline STT language hints, org-scoped memory, and doctor list cap`.

---

### Task 4: DID-Gated Wiring & Tenant Struct Whitelist

**Files:**
- Modify: `omnirelay-voice/tools/tenant_registry.py`
- Modify: `omnirelay-voice/pipeline/factory.py`
- Test: `omnirelay-voice/tests/test_did_pipeline_gating.py`

- [ ] **Step 1: Write test for DID pipeline gating**
  Verify:
  1. Call to `08047283676` returns standard unwrapped `CartesiaTTSService`.
  2. Call to `08047283678` returns `CachedTTSService`.
  3. `register_tenant_config()` retains `use_cached_tts` and `reply_style`.

- [ ] **Step 2: Run test to confirm failure**
  Run `pytest tests/test_did_pipeline_gating.py`.

- [ ] **Step 3: Implement DID gating**
  - Update `tenant_registry.py:96` `tenant_struct` allowlist to include `use_cached_tts` and `reply_style`.
  - Configure `08047283678` (Sunrise Dental) with `use_cached_tts: True` and voice `a0e99841-438c-4a64-b679-ae501e7d6091`.
  - In `factory.py:177`, conditionally wrap `tts_service = CachedTTSService(...)` only if `tenant.get("use_cached_tts")` is True.

- [ ] **Step 4: Run test to confirm pass**
  Run `pytest tests/test_did_pipeline_gating.py`.

- [ ] **Step 5: Commit Task 4**
  Commit as `feat(voice): wire DID-gated cached TTS and whitelist tenant attributes`.

---

### Task 5: Pre-rendering Static Audio for Test DID `08047283678`

**Files:**
- Target: Pre-rendered PCM files in `/home/ubuntu/omnirelay-voice/cache/` (or local cache dir)
- Script: `omnirelay-voice/scripts/prerender_static_audio.py`

- [ ] **Step 1: Run dry-run for test DID `08047283678`**
  Execute `python scripts/prerender_static_audio.py --tenant 08047283678 --vendor cartesia --voice-id a0e99841-438c-4a64-b679-ae501e7d6091 --dry-run` and verify phrase count (23 phrases, 937 chars).

- [ ] **Step 2: Render static audio files**
  Execute pre-render with active `CARTESIA_API_KEY`. Verify all 23 phrases rendered to disk.

- [ ] **Step 3: Commit pre-rendered registry reference**
  Commit as `chore(voice): pre-render static audio cache for test DID 08047283678`.

---

### Task 6: Live Telemetry Verification & Acoustic Join Test

- [ ] **Step 1: Run local full test suite**
  Execute `python run_all_tests.py` and verify 100% green.

- [ ] **Step 2: Deploy to OCI VPS (`130.210.29.75`)**
  Sync updated files and restart container `omnirelay-voice-agent`.

- [ ] **Step 3: Test call verification**
  - Verify inbound call to production DID `08047283676` runs 100% baseline code.
  - Verify call to test DID `08047283678` hits cache with telemetry `chars_from_cache > 40%`.
  - Perform listening test for acoustic join. If prosody jump is noticeable, disable carrier-split in config.
