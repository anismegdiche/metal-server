# AI run step performance baseline

## How to run
- Command: `yarn workspace @metal/server tsx scripts/bench-ai-run.ts` (after Phase 0 scaffold is added)
- Plan(s): `text-sentiment-analysis-xx` (N=2000 rows), `text-translation-xx` (N=2000 rows)
- Notes: record Docker stats, container count, and any retries/429s observed during the run.

## Environment
- Date:
- Host/OS:
- Node:
- Docker:
- `config.yml` `server.ai-engines` relevant keys:

## Results (append after each phase)

### Baseline (pre-Phase 1+)
| Scenario | N | Total time (s) | rows/s | 429 count (observed) | retry attempts (observed) | avg CPU (%) | container count (peak) | Notes |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| text-sentiment-analysis-xx | 2000 |  |  |  |  |  |  |  |
| text-translation-xx | 2000 |  |  |  |  |  |  |  |

### After Phase 1
| Scenario | N | Total time (s) | rows/s | 429 count (observed) | retry attempts (observed) | avg CPU (%) | container count (peak) | Notes |
|---|---:|---:|---:|---:|---:|---:|---:|---|

### After Phase 2
...

### Implementation status (static verification)
- TypeScript typecheck: passed (`tsc --noEmit`)
- Vitest targeted suites: passed (`Run`, `BoundedDispatcher`, `aiHttpRetry`, `aiPerfConfig`)
- Python worker compile: passed (`python -m compileall`)
- Benchmarks: not executed in this environment (requires Docker + model images)

(continue for each phase)
