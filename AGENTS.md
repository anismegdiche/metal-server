# Metal Server — Conventions & Patterns

> Monorepo (yarn workspaces: `apps/*`, `packages/*`, `docs`). Use `yarn` and the `"workspace:*"` protocol for inter-package deps. Paths below are relative to `apps/server/` unless noted.

## Workspaces

| Path           | Role                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/server`  | Express + TS middleware/ETL/AI server — DuckDB `DataTable`, plan ETL, Docker AI engines, MCP adapter (`@metal/server`)                                                                                       |
| `apps/studio`  | Nuxt 4 / Vue 3 studio — `@nuxt/ui` v4, Tailwind v4 (`@metal/studio`)                                                                                                                                         |
| `apps/metrics` | ZeroMQ pub/sub metrics service (`@metal/metrics`)                                                                                                                                                            |
| `packages/*`   | `@metal/config` (config/env helpers), `logger` (`LogFunction` decorator), `types` (types + zod), `utils` (`JsonUtils`/`StringUtils`/`Stringify`), `messaging` (ZeroMQ pub/sub + DI), `persistent-map` (LMDB) |
| `docs`         | VitePress site (`@metal/docs`)                                                                                                                                                                               |
| `examples/*`   | `ai-server` (MCP server), `ai-chat` (Nuxt chat) — not workspaces                                                                                                                                             |

## 1. Workspace Conventions

- Names are `@metal/<name>`; `docs` is the exception.
- Import by package name, never cross-app relative paths. Packages expose entry points through `"exports"` — add new ones there.
- `@metal/messaging` has **no root `"."` export** — use subpaths (`/publisher`, `/subscriber`, `/registry`, `/di/container`, `/decorators/*`).
- `@metal/utils` exports `"."` plus `./string-utils`, `./json-utils`, `./json-utils/stringify`, `./json-utils/to-text-list`.
- Build all: `yarn all:build:workspaces`. Each workspace owns its `tsconfig.json` and declares inter-workspace deps with `workspace:*`.
- **Biome** (root `biome.json`, `apps/server` only, not a root dep) — there is no `lint` script:
  `yarn workspace @metal/server dev:lint` · `dev:check` · `dev:format`
- **Studio** ESLint: `yarn workspace @metal/studio dev:lint` · `dev:typecheck`
- Studio: single `app/layouts/default.vue` (sidebar + header tabs), global `middleware/auth.global.ts`, `nuxt-auth-utils` behind `server/routes/server-api/`. One folder per sidebar item (`pages/dashboard/index.vue`, `pages/config/info.vue`).

## 2. Module Structure

```
src/modules/<module>/
  @consts.ts      — string enums (DATA_PROVIDER, STEP, STORAGE_TYPE, AUTH_PROVIDER, AI_ENGINE, …)
  <Module>.ts     — main class (factory or controller)
  _hook.ts        — exports RegisterMiddleware() → Express router via ServerEndpoint
  base/           — I<Module>.ts interface + abs<Module>.ts abstract base
  providers/      — concrete impls (source/storage/auth/content/webservice)
  routes/ response/ types/ __tests__/
  consts/ engine/ docker-services/ steps/   — complex modules only (plan, ai-engine)
```

Modules: `ai-engine`, `api`, `apikey`, `auth`, `cache`, `content`, `core`, `errors`, `mcp`, `metrics`, `plan`, `sandbox`, `schema`, `source`, `storage`, `webservice`. Same filenames repeating across modules is intentional; `ls` the module before assuming a folder exists.

## 3. Code Style & TypeScript

- ESM everywhere; the server is bundled with tsup (`format: ["esm"]`).
- Relative imports for intra-app code, no path aliases; cross-workspace by package name.
- `import type` for type-only imports (`verbatimModuleSyntax: true`).
- Strict TS from root `tsconfig.common.json`: `strict`, `noUncheckedIndexedAccess`, `esModuleInterop`, `skipLibCheck`. Decorators on (`experimentalDecorators`, `emitDecoratorMetadata`).
- Biome format: tabs, `lineWidth: 120`, double quotes, **no semicolons** (`asNeeded`), bracket spacing.

## 4. Naming

| Kind                      | Convention                  | Examples                                                       |
| ------------------------- | --------------------------- | -------------------------------------------------------------- |
| Enums                     | ALL_CAPS_SNAKE              | `DATA_PROVIDER.POSTGRES`, `STEP.SELECT`, `STORAGE_TYPE.AWS_S3` |
| Zod schemas (plan/global) | `z_U__<scope>_<name>`       | `z_U__plans_plan_insert_Params`                                |
| Inferred types            | `U__<scope>_<name>`         | `U__plans_plan__step`                                          |
| Config/engine schemas     | `z_T__<name>` / `T__<name>` | `z_T__ai_engines_ai_engine`                                    |
| Schema request types      | `TSchemaRequest<Op>`        | `TSchemaRequestSelect`                                         |
| Other types               | `T_` prefix                 | `T_StepResult`, `TContext`, `TInternalResponse`                |
| Private helpers           | underscore prefix           | `_schemaOperation()`                                           |
| Row-level step fns        | `_<stepName>Row`            | `_insertRow()`, `_mapRow()`                                    |
| Constants files           | `@consts.ts`                | `src/modules/plan/@consts.ts`                                  |
| Params directories        | `U__plans_params/`          | `src/modules/plan/types/`                                      |

## 5. DataTable

`src/types/DataTable.ts` — universal container over DuckDB (optionally persistent/encrypted on disk).

```ts
const dt = new DataTable("name", rows?, metaData?, { persistent: true, batchSize: 100 })

await dt.Rows({ includeIndex, fields, filter, skip, limit, sort, fnMap, fnFilter })
await dt.Count() / FieldsSet() / GetFieldValues<T>("field")
await dt.RowsIterator({ batchSize }) / ForEach(fn, params) / FreeSql({ sqlQuery, returnData })
await dt.RowsSet(rows) / RowsAdd(rows) / RowsUpdate(row, cond?) / RowsDelete(cond?)
await dt.RowsMap(fnMap, cond?) / Sort(fields) / Pick(fields) / Omit(fields) / Copy(name?, params?)
await dt.SnapshotSave(name) / SnapshotLoad(name) / SnapshotDelete(name) / SnapshotList() / SnapshotExists(name)
await dt.MoveToDisk() // dt.Dispose() closes DuckDB + deletes the persistent file
```

- `Fields` is a sync getter (field → type); `GetFieldNames()` is sync too.
- System fields are `__`-prefixed: `__seq__`, `__idx__`, `__data__`, `__deleted__`, `__created_at__`.

## 6. Plan Steps

All steps in `src/modules/plan/steps/` follow the template below (`Insert.ts` is the reference):

```ts
export async function StepName(stepParams: U__plans_plan__step_Params, $context: Partial<TContext>): Promise<DataTable> {
  Assert.Var<U__plans_plan_stepName_Params>(
    stepParams,
    z_U__plans_plan_stepName_Params.safeParse(stepParams).success,
    `${STEP.STEPNAME}: Wrong argument passed ${JsonUtils.Stringify(stepParams)}`,
  )
  const $__stepParams = PlaceHolder.EvaluateJsCode<U__plans_plan_stepName_Params>(stepParams, new Sandbox($context))
  const { data: planData } = $context?.$plan as NonNullable<Record<string, unknown>>
  Assert.Var<DataTable>(planData, "Data is not initialized")

  const $__schemaRequest = omit($__stepParams, "on-error")
  $context = merge($context, DATAPROVIDER.GetContext($__schemaRequest))

  if ($__schemaRequest.schema) {
    await _schemaOperation($__schemaRequest, $context) // external backend
    return planData
  }
  return _planOperation($__schemaRequest, $context) // in-memory
}
```

- Private helpers are underscore-prefixed and non-exported; the row function (only when the step supports `scope: row`) is `_<stepName>Row(row, stepParams, $context)`.
- `DATAPROVIDER` (`consts/DATAPROVIDER.ts`) is a shared `new MemoryData()`; `GetContext(req)` returns `{ $schema, $entity, $options }`.
- **`sort` step**: `fields` is a mapping object `{ id: "asc", name: "desc" }`, never an array. Studio emits `params.fields` (type `kv`, `SORT_DIRECTIONS`), never `params.sort`.
- Row-level fns exist only for `_insertRow`, `_pickRow`, `_runRow`, `_anonymizeRow`, `_omitRow`, `_mapRow`, `_removeEmptyFieldsRow` — Select/Update/Delete/Join/Sync/Sort do not support `scope: row`.
- **AI `run` presets (studio)** live in `apps/studio/app/utils/plans/stepRegistry.ts`, keyed `run-<ai>-<task>` with fixed `ai`/`task`; they serialize under the `run` key (`{ run: { ai, task, ...params } }`) and `parseStep()` maps back via `aiTaskToStepKey()`. The generic `run` entry is `hidden: true`. Tasks whose params are `z.undefined()` take no `params` key or form fields; object params use the `json` field type.
- **Table-level tasks** (`DATA_TABLE_TASKS` in `consts/DATA.ts`: `data-anomaly-detection`, `data-column-type-detection`) need every row in ONE `RunBatch` call — `Data.Run` / `_runRow` reject them, and their presets have no `supportsScopeRow`. A new AI task needs a preset entry plus server `AiEngine` support.

**Registration in `Step.ts` (`ExecuteCaseMap`)** — data steps are wrapped; pass the row fn only when supported:

```ts
[STEP.INSERT]: Step.WrapStepWithSignal(
  async (stepParams, $context) => (await import("./steps/Insert")).Insert(stepParams, $context),
  async (row, stepParams, $context) => (await import("./steps/Insert"))._insertRow(row, stepParams, $context),
),
```

`WrapStepWithSignal(fnStep, fnRow?, signal = STEP_SIGNAL.NEXT)` emits `PLAN_METRICS.STEP_START`/`STEP_END`, routes through `Step.OnError()` when `on-error` exists, and returns `T_StepResult` `{ data, signal, outcome, $context, error? }`.

`STEP` enum: `DEBUG, SELECT, UPDATE, DELETE, INSERT, JOIN, FIELDS, SORT, RUN, SYNC, ANONYMIZE, REMOVE_DUPLICATE, LIST_ENTITIES, BREAK, PICK, OMIT, MAP, SET_VAR, CLEAR, REMOVE_EMPTY_FIELDS` (`plan/@consts.ts`; `FIELDS` maps to `steps/Pick.ts`).

## 7. Provider Factories

Every provider type (data, storage, auth, content, webservice, AI engine) lazy-loads the same way: cached instance → in-flight promise → `import()` → register → `Clone()`. See `src/modules/source/DataProvider.ts`.

- `Clone()` before returning — never share an instance. **Exceptions:** `AuthProvider` and `AiEngine` return shared instances.
- Register **after** successful instantiation; clear the in-flight promise in `finally`.
- `StorageProvider` uses `Factory<Promise<IStorageProvider>>`; `ContentProvider` uses a `Record<CONTENT, { import }>` map.

## 8. Interfaces & Abstract Bases

- `I<Module>` extends `clsClonable` + `clsContext` (data providers); `abs<Module>` extends `Mixin(clsClonable, clsContext)`.
- `absStorageProvider`, `absContentProvider`, `absWebServiceProvider`, `absAiEngine` extend `clsClonable` only; `absAuthProvider` is a plain abstract class.
- `clsContext.GetContext(req)` → `{ $entity, $schema, $options }`.
- Data provider contract: `Init`, `Connect`, `Disconnect`, `ListEntities`, `AddEntity`, `Select`, `Insert`, `Update`, `Delete`, `EscapeEntity`, `EscapeField`, `GetSqlQuery`, `GenerateSql*`. The base class provides `GenerateSql*`, `CacheSet`/`CacheRemove`, `SetConfig`.

## 9. Errors

- `HttpErrorBase.ts` (re-exported by `HttpErrors.ts`): `BadRequest` 400, `Unauthorized` 401, `Forbidden` 403, `NotFound` 404, `MethodNotAllowed` 405, `ContentTooLarge` 413, `TooManyRequests` 429, `InternalServerError` 500, `NotImplemented` 501, `ConfigFileError`.
- `HttpErrorSwitch(status, message)` maps a status to the class; `HttpErrorLog(e)` logs (Warn on 404).
- `Assert.Condition(cond, message)` · `Assert.Var<T>(value, message, err?)` or `(value, condition, message, err?)` · `Assert.Get<T>(…)` (same overloads, returns the value) · `Assert.ZodSchema<T>(value, schema, message)`.
- Plan errors: `Step.OnError()` / `OnErrorStep()` / `OnErrorRow()`; scope `STEP` (default) or `ROW`; strategies `THROW` / `SKIP` / `RETRY` (`attempts`, `delay`, `backoff` FIXED/LINEAR/EXPONENTIAL, `max-delay`, `after-retries`) / `SINK` (failed rows → sink entity, marked deleted).
- Always thread error context through `$context` (`$context.$error` = `T_StepErrorDetails` `{ message, type, timestamp, attempt, step }`).

## 10. Dynamic Expressions

Every step evaluates `${{ … }}` first:

```ts
const $__stepParams = PlaceHolder.EvaluateJsCode(stepParams, new Sandbox($context))
```

- `Sandbox` uses vm2 with a 5s timeout and blacklists `require`, `child_process`, `process`, `fetch`, `eval`, prototype pollution, SQL injection, infinite loops.
- Context: `$schema`, `$entity`, `$options`, `$request`, `$row`, `$response`, `$plan`, `$result`, `$vars`, `$error`, `$utils` (`JSON`, `Math`, `_`, `newUuid`).

## 11. Testing (Vitest)

**Rule:** every change ships with tests — new coverage for new behavior, updated coverage for changed behavior, success and error paths.

- Central config: root `vitest.config.ts` (`test.projects`). Projects: server, types, logger, utils, config, persistent-map (server + logger use `vitest.setup.ts` + `globals`).
- `yarn vitest run` (all) · `yarn workspace @metal/server test` (one project).
- New workspace with tests: add a project entry in `vitest.config.ts` and a `"test": "vitest run --project <name>"` script.
- Mock Node builtins with `vi.mock("node:fs", async () => ({ ...vi.importActual("fs") }))`; `Dispose()` DataTables in `afterEach` when reused.

## 12. Auth & API Layer

- Providers `AUTH_PROVIDER`: `DEMO`, `LOCAL` (bcrypt), `OIDC` (openid-client). `AUTH_PERMISSION`: `ADMIN="a"`, `CREATE="c"`, `READ="r"`, `UPDATE="u"`, `DELETE="d"`, `LIST="l"` (a permission string is a unique-letter subset, max 6).
- JWT (1h) via `User`; sessions and API keys live in `PersistentMap` (`EnvSessionsDataPath()`, `EnvApiKeysDataPath()`). API keys are `sk_`-prefixed, sha256-hashed, accepted as Bearer tokens.
- `Roles.CheckPermission(user, entity?, permission)` throws `HttpErrorForbidden`. Current user is on the request as `__METAL_CURRENT_USER`; guard with `RequestHandler.CheckRequestHasCurrentUser`.
- Requests: `TSchemaRequest*` (`schema/types/TSchemaRequest.ts`) with `fields`, `filter`, `filter-expression`, `sort`, `cache`, `anonymize`, `data`. Responses: `TSchemaResponse` `{ schema, entity?, status, data: DataTable }`, wrapped internally as `TInternalResponse<T>` `{ StatusCode, Body? }` and built with `HttpResponse.Ok()/Created()/NoContent()` + `Convert.InternalResponseToResponse()`.
- Routes are centralized in the `ROUTE` enum (`core/@consts.ts`): `/user`, `/schema`, `/mcp`, `/health`, `/api-docs`, `/api/server`, `/api/plan`, `/api/cache`, `/api/schedule`, `/api/metrics`, `/api/keys`. Admin API (`src/modules/api/`) is admin-only.
- MCP (`src/modules/mcp/`): `McpAdapter` maps MCP tools to `AUTH_PERMISSION`; enabled by `server.endpoints.enable-mcp`.

## 13. Adding Providers

**Data provider** — create `src/modules/source/providers/YourData.ts` extending `absDataProvider` (implement the contract in §8, use `Assert` and `HttpError*`), then add it to `DataProvider.#providerMap`, add a `DATA_PROVIDER` value in `source/@consts.ts`, add `U__source_<name>.ts` if the config shape is new, and add tests under `providers/__tests__/`.

**Storage provider** — create `src/modules/storage/providers/YourStorage.ts` extending `absStorageProvider` (implement `IsConfigValid`, `Init`, `Connect`, `Disconnect`, `FolderIsExist/Create/ListFolders/ListFiles`, `FileIsExist/Read/Write/Rename/Delete`; `Read` returns `Readable`), register in `StorageProvider.#providerMap`, add a `STORAGE_TYPE` value (`FILESYSTEM`, `FTP`, `SFTP`, `AZURE_BLOB`, `AZURE_FILE`, `AZURE_DATALAKE_G2`, `AWS_S3`), add `U__storage_<name>.ts`.

**AI engine** — add an `AI_ENGINE` value (`OCR`, `TEXT`, `IMAGE`, `AUDIO`, `DOCUMENT`, `DATA`), a task constant file in `ai-engine/consts/` (and the engine in `ENGINE_TASKS` of `z_AI_ENGINE_TASK_MATRIX`), an engine class in `ai-engine/engine/` (kebab-case plan params mapped to the service's snake_case), and a docker service in `ai-engine/docker-services/` (base image from `BASE_IMAGE_BY_ENGINE`; shared stacks build `FROM` a model image — add to `ModelDockerServices`, `MODEL_IMAGE_BY_AI_TASK`, and `docker-compose.yml`). Register in `AiEngine`'s `engineLoaders` or `AiBuilder`, then add config types under `ai-engine/types/`.

## 14. Configuration

- `config/config.yml` (zod-validated by `U_config` in `core/types/U_config.ts`) plus `config/.env`. Sections: `version`, `server`, `roles`, `users`, `sources`, `schemas`, `plans`, `schedules`, `ai-engines`, `mcp`.
- Loaded by `ConfigManager` (`ConfigFilePath="./config/config.yml"`) through the disk-cached `ConfigStore`; hot-reload with `POST /api/server/reload` / `POST /api/server/reload-plans`.
- Runtime paths come from `@metal/config` helpers: `EnvGetDataTablesDataPath()` (`./data/tables`), `EnvLogsDataPath()`, `EnvSessionsDataPath()`, `EnvApiKeysDataPath()`, `EnvGetAiEnginesModelsPath()`, `EnvGetMetricsDataPath()`, `EnvGetMetricsTcpAddress()`, `EnvGetServerAddress()`, `EnvGetStudioHost()`, `EnvGetStudioPort()`.

## 15. Adding a Workspace

**App** — create `apps/<name>/` with `package.json` (`@metal/<name>`, `"type": "module"`, `"private": true`, `build` script), `workspace:*` deps, `tsconfig.json`, and a `vitest.config.ts` project + `test` script if tested.

**Package** — same, in `packages/<name>/`, with an `"exports"` field for its entry points and `"build": "tsc"`.
