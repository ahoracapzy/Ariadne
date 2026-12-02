import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { z } from 'zod';
import { ACCEPTED_FILE_FORMATS, FILE_FORMAT } from '../shared/schema';

export const KDF_DEFAULTS = { N: 32768, r: 8, p: 1 } as const;
const KEY_LEN = 32;

const kdfSchema = z.object({
  name: z.literal('scrypt'),
  N: z
    .number()
    .int()
    .min(16384)
    .max(131072)
    .refine((n) => (n & (n - 1)) === 0, 'N must be a power of two'),
  r: z.literal(8),
  p: z.literal(1),
  salt: z.string().min(16).max(100),
});
export type Kdf = z.infer<typeof kdfSchema>;

export const plainFileSchema = z.object({
  format: z.enum(ACCEPTED_FILE_FORMATS),
  version: z.literal(1),
  encrypted: z.literal(false),
  vault: z.unknown(),
});

export const encryptedFileSchema = z.object({
  format: z.enum(ACCEPTED_FILE_FORMATS),
  version: z.literal(1),
  encrypted: z.literal(true),
  kdf: kdfSchema,
  cipher: z.literal('aes-256-gcm'),
  iv: z.string().min(8).max(40),
  tag: z.string().min(8).max(40),
  data: z.string().max(70_000_000),
});
export type EncryptedFile = z.infer<typeof encryptedFileSchema>;
export type PlainFile = z.infer<typeof plainFileSchema>;

export function parseContainer(text: string): { kind: 'plain'; file: PlainFile } | { kind: 'encrypted'; file: EncryptedFile } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This is not an Ariadne file.');
  }
  const enc = encryptedFileSchema.safeParse(raw);
  if (enc.success) return { kind: 'encrypted', file: enc.data };
  const plain = plainFileSchema.safeParse(raw);
  if (plain.success) return { kind: 'plain', file: plain.data };
  throw new Error('This is not a valid Ariadne file.');
}

export function newKdf(): Kdf {
  return { name: 'scrypt', ...KDF_DEFAULTS, salt: randomBytes(16).toString('base64') };
}

export function deriveKey(passphrase: string, kdf: Kdf): Promise<Buffer> {
  const salt = Buffer.from(kdf.salt, 'base64');
  return new Promise((resolve, reject) => {
    scrypt(passphrase.normalize('NFKC'), salt, KEY_LEN, { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 256 * kdf.N * kdf.r }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** The header is bound to the ciphertext as additional authenticated data. */
function aad(kdf: Kdf, format: string): Buffer {
  return Buffer.from(JSON.stringify({ format, version: 1, encrypted: true, kdf, cipher: 'aes-256-gcm' }), 'utf8');
}

export function encryptText(plaintext: string, key: Buffer, kdf: Kdf): EncryptedFile {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad(kdf, FILE_FORMAT));
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    format: FILE_FORMAT,
    version: 1,
    encrypted: true,
    kdf,
    cipher: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  };
}

export function decryptText(file: EncryptedFile, key: Buffer): string {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(file.iv, 'base64'));
  decipher.setAAD(aad(file.kdf, file.format));
  decipher.setAuthTag(Buffer.from(file.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(file.data, 'base64')), decipher.final()]).toString('utf8');
}
