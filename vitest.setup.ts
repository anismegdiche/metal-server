/** biome-ignore-all lint/suspicious/noExplicitAny: !+ */
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { EnvInit } from '@metal/config';
import { Logger } from '@metal/logger';
import { vi } from 'vitest'

const noop = () => { }

// silence all side-effecting methods
vi.spyOn(Logger, 'Trace').mockImplementation(noop)
vi.spyOn(Logger, 'Debug').mockImplementation(noop)
vi.spyOn(Logger, 'Info').mockImplementation(noop)
vi.spyOn(Logger, 'Warn').mockImplementation(noop)
vi.spyOn(Logger, 'Error').mockImplementation(noop)
vi.spyOn(Logger, 'SetLevel').mockImplementation(noop)
vi.spyOn(Logger, 'EnableAll').mockImplementation(noop)
vi.spyOn(Logger, 'LogFunction').mockImplementation(noop)

// Morgan middleware must still call next()
Logger.RequestMiddleware = (_req: any, _res: any, next: any) => next()

// Prevent Logger.db.set() crashes when @Logger.LogFunction decorator fires events on Logger.Bus
Logger.db = new Map() as any

// Metrics/auth side effects run during tests even when the server entrypoint is not loaded.
// Give them an initialized Env backed by temp paths so they cannot crash on undefined Env.server.
const testDataPath = join(tmpdir(), `metal-vitest-${process.pid}`)
mkdirSync(testDataPath, { recursive: true })
const testPath = (name: string) => relative(process.cwd(), join(testDataPath, name))
process.env.METRICS_DB_PATH ??= testPath('metrics')
process.env.DATATABLES_PATH ??= testPath('tables')
process.env.AI_MODELS_PATH ??= testPath('models')
process.env.API_KEYS_PATH ??= testPath('api-keys')
process.env.SESSIONS_PATH ??= testPath('sessions')
process.env.LOGS_PATH ??= testPath('logs')
EnvInit(process.cwd())
process.on('exit', () => rmSync(testDataPath, { recursive: true, force: true }))

