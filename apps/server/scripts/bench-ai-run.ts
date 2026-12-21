/**
 * Phase 0 benchmark scaffold (not wired into CI).
 *
 * Goal (from plan): run a plan with N=2000 rows through text-sentiment-analysis-xx and
 * text-translation-xx, record total time / rows/s / 429s / retries / avg CPU / container count,
 * append to docs/perf/baseline.md.
 *
 * Usage (adjust to your plan name and data source):
 *   yarn workspace @metal/server tsx scripts/bench-ai-run.ts --plan <planName> --task text-sentiment-analysis-xx --n 2000
 *
 * NOTE: This file is a placeholder. Fill in by importing the same plan execution path as
 * the server (e.g. PlansManager + Plan.Process / API path) once you have a deterministic
 * input DataTable/plan configuration for benchmarks.
 */

console.log("bench-ai-run: implement plan execution harness + metrics capture here (Phase 0).")
console.error("See docs/perf/baseline.md for the template.")
process.exit(1)
