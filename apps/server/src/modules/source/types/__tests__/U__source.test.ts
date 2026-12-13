import { describe, expect, it } from "vitest"
import { DATA_PROVIDER } from "../../@consts"
import { z_U__sources_source } from "../../../core/types/U__sources"
import { z_U__source_memory } from "../U__source_memory"
import { z_U__source_metal } from "../U__source_metal"
import { z_U__source_postgres } from "../U__source_postgres"
import { z_U__source_mysql } from "../U__source_mysql"
import { z_U__source_mongodb } from "../U__source_mongodb"
import { z_U__source_sqlserver } from "../U__source_sqlserver"
import { z_U__source_azure_cosmosdb } from "../U__source_azure_cosmosdb"
import { z_U__source_azure_sqldb } from "../U__source_azure_sqldb"
import { z_U__source_fake_data } from "../U__source_fake_data"
import { z_U__source_plans } from "../U__source_plans"
import { z_U__source_storage } from "../U__source_storage"
import { z_U__source_webservice } from "../U__source_webservice"

describe("source types schema validation", () => {
	it("memory", () => { expect(z_U__source_memory.parse({})).toBeDefined() })
	it("metal", () => { expect(z_U__source_metal.parse({ provider: DATA_PROVIDER.METAL, host: "http://localhost", user: "u", password: "p", database: "d" })).toBeDefined() })
	it("postgres", () => { expect(z_U__source_postgres.parse({ provider: DATA_PROVIDER.POSTGRES, host: "h", user: "u", password: "p", database: "d" })).toBeDefined() })
	it("mysql", () => { expect(z_U__source_mysql.parse({ provider: DATA_PROVIDER.MYSQL, user: "u", password: "p", database: "d" })).toBeDefined() })
	it("mongodb", () => { expect(z_U__source_mongodb.parse({ provider: DATA_PROVIDER.MONGODB, host: "h", database: "d" })).toBeDefined() })
	it("sqlserver", () => { expect(z_U__source_sqlserver.parse({ provider: DATA_PROVIDER.MSSQL, host: "h", user: "u", password: "p", database: "d" })).toBeDefined() })
	it("azure cosmosdb", () => { expect(z_U__source_azure_cosmosdb.parse({ provider: DATA_PROVIDER.AZURE_COSMOSDB, database: "d" })).toBeDefined() })
	it("azure sqldb", () => { expect(z_U__source_azure_sqldb.parse({ provider: DATA_PROVIDER.AZURE_SQLDB, host: "h", user: "u", password: "p", database: "d" })).toBeDefined() })
	it("fake data", () => { expect(z_U__source_fake_data.parse({ provider: DATA_PROVIDER.FAKE_DATA, options: { entities: { e: {} } } })).toBeDefined() })
	it("plans", () => { expect(z_U__source_plans.parse({ provider: DATA_PROVIDER.PLANS })).toBeDefined() })
	it("storage folders", () => { expect(z_U__source_storage.parse({ provider: DATA_PROVIDER.STORAGE, options: { "storage-mode": "folders", "storage-type": "fs", folder: "." } })).toBeDefined() })
	it("rejects unknown provider", () => { expect(() => z_U__sources_source.parse({ provider: "nope" })).toThrow() })
})