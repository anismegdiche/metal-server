import { describe, expect, it } from "vitest"
import { STORAGE_TYPE } from "../../@consts"
import { z_U__storage } from "../U__storage"
import { z_U__storage_fs } from "../U__storage_fs"
import { z_U__storage_ftp } from "../U__storage_ftp"
import { z_U__storage_sftp } from "../U__storage_sftp"
import { z_U__storage_azblob } from "../U__storage_azblob"
import { z_U__storage_azfs } from "../U__storage_azfs"
import { z_U__storage_azdatalake } from "../U__storage_azdatalake"
import { z_U__storage_s3 } from "../U__storage_s3"

describe("storage types schema validation", () => {
	it("fs", () => { expect(z_U__storage_fs.parse({ "storage-type": STORAGE_TYPE.FILESYSTEM, folder: "." })).toBeDefined() })
	it("ftp", () => { expect(z_U__storage_ftp.parse({ "storage-type": STORAGE_TYPE.FTP, host: "h", user: "u", password: "p" })).toBeDefined() })
	it("sftp", () => { expect(z_U__storage_sftp.parse({ "storage-type": STORAGE_TYPE.SFTP, host: "h", user: "u", password: "p" })).toBeDefined() })
	it("azblob", () => { expect(z_U__storage_azblob.parse({ "storage-type": STORAGE_TYPE.AZURE_BLOB, "connection-string": "cs", container: "c" })).toBeDefined() })
	it("azfs", () => { expect(z_U__storage_azfs.parse({ "storage-type": STORAGE_TYPE.AZURE_FILE, "connection-string": "cs", "share-name": "s" })).toBeDefined() })
	it("azdatalake", () => { expect(z_U__storage_azdatalake.parse({ "storage-type": STORAGE_TYPE.AZURE_DATALAKE_G2, "connection-string": "cs", container: "c" })).toBeDefined() })
	it("s3", () => { expect(z_U__storage_s3.parse({ "storage-type": STORAGE_TYPE.AWS_S3, bucket: "b", region: "r" })).toBeDefined() })
	it("discriminated union fs", () => { expect(z_U__storage.parse({ "storage-type": STORAGE_TYPE.FILESYSTEM, folder: "." })).toBeDefined() })
	it("rejects unknown storage-type", () => { expect(() => z_U__storage.parse({ "storage-type": "nope" })).toThrow() })
	it("rejects missing required", () => { expect(() => z_U__storage_fs.parse({})).toThrow() })
})