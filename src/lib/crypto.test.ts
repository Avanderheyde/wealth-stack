import { describe, it, expect } from "vitest";
import { encrypt, decrypt, deriveKey } from "./crypto";

describe("crypto", () => {
  const passphrase = "test-passphrase-123";

  it("encrypts and decrypts a string", () => {
    const key = deriveKey(passphrase);
    const plaintext = "access-sandbox-abc123";
    const encrypted = encrypt(plaintext, key);
    expect(encrypted).not.toBe(plaintext);
    expect(encrypted).toContain(":");
    const decrypted = decrypt(encrypted, key);
    expect(decrypted).toBe(plaintext);
  });

  it("produces different ciphertext each time", () => {
    const key = deriveKey(passphrase);
    const a = encrypt("secret", key);
    const b = encrypt("secret", key);
    expect(a).not.toBe(b);
  });

  it("fails to decrypt with wrong key", () => {
    const key1 = deriveKey("passphrase-one");
    const key2 = deriveKey("passphrase-two");
    const encrypted = encrypt("secret", key1);
    expect(() => decrypt(encrypted, key2)).toThrow();
  });
});
