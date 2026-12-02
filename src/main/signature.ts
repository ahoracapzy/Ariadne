import { createPublicKey, verify } from 'node:crypto';
import { envelopeSchema, manifestPayloadSchema, type ManifestPayload } from '../shared/update';

/** Returns the verified payload, or throws with a short reason. */
export function verifyManifest(text: string, publicKeyPem: string): ManifestPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('The update notice is not valid JSON.');
  }
  const env = envelopeSchema.safeParse(raw);
  if (!env.success) throw new Error('The update notice has the wrong shape.');
  let ok = false;
  try {
    ok = verify(null, Buffer.from(env.data.payload, 'utf8'), createPublicKey(publicKeyPem), Buffer.from(env.data.signature, 'base64'));
  } catch {
    ok = false;
  }
  if (!ok) throw new Error('The update notice signature is not valid.');
  let payloadRaw: unknown;
  try {
    payloadRaw = JSON.parse(env.data.payload);
  } catch {
    throw new Error('The update notice payload is not valid JSON.');
  }
  const payload = manifestPayloadSchema.safeParse(payloadRaw);
  if (!payload.success) throw new Error('The update notice has invalid fields.');
  return payload.data;
}
