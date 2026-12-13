import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const _testDir = dirname(fileURLToPath(import.meta.url))
const _dockerServicesDir = resolve(_testDir, "../../../../../../.docker/ai-engines/services")

function _dockerFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((entry) => {
		const fullPath = join(dir, entry)
		if (statSync(fullPath).isDirectory()) return _dockerFiles(fullPath)
		return /dockerfile/i.test(entry) ? [fullPath] : []
	})
}

describe("AI engine Dockerfiles", () => {
	it("use a supported Debian base image (no EOL bullseye)", () => {
		const files = _dockerFiles(_dockerServicesDir)
		expect(files.length).toBeGreaterThan(0)

		for (const file of files) {
			expect(readFileSync(file, "utf8"), file).not.toMatch(/FROM\s+python:\S*-bullseye/)
		}
	})
})
