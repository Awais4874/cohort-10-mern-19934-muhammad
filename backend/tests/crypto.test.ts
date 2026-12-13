import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../src/utils/crypto.js";

test("password hashes are salted and verify the original password", async () => {
  const first = await hashPassword("NotesMeshPass123");
  const second = await hashPassword("NotesMeshPass123");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("NotesMeshPass123", first), true);
  assert.equal(await verifyPassword("WrongPassword123", first), false);
});

test("malformed password hashes are rejected", async () => {
  assert.equal(await verifyPassword("NotesMeshPass123", "not-a-hash"), false);
});
