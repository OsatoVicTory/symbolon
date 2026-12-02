import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { keyFileJson, writeKeyFile } from "../src/keyFileWriter.js";

describe("key file", () => {
  const seed = new Uint8Array(32).fill(7);

  it("holds only the seed, never a recovery phrase", () => {
    const f = JSON.parse(keyFileJson("qorechain-diana", "qor1x", seed));
    assert.deepEqual(Object.keys(f).sort(), ["address", "chainId", "kind", "seed", "version"]);
    assert.equal(f.kind, "symbolon-key-file");
    assert.equal(f.seed, "07".repeat(32));
  });

  it("refuses a seed of the wrong size", () => {
    assert.throws(() => keyFileJson("qorechain-diana", "qor1x", new Uint8Array(31)));
  });

  it("never overwrites an existing file unless told to", () => {
    const dir = mkdtempSync(join(tmpdir(), "symbolon-"));
    const path = join(dir, "k.json");
    writeKeyFile(path, "a");
    assert.throws(() => writeKeyFile(path, "b"), /already exists/);
    writeKeyFile(path, "c", true);
    assert.equal(readFileSync(path, "utf8"), "c");
    assert.ok(statSync(path).isFile());
  });
});
