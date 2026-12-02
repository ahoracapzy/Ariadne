import { randomBytes } from 'node:crypto';

/**
 * Shamir secret sharing over GF(256): the passphrase is split into N cards, any K of them rebuild it,
 * fewer than K reveal nothing. Each card is a short code that carries its own typo check.
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    let x2 = x << 1;
    if (x2 & 0x100) x2 ^= 0x11b;
    x = (x2 ^ x) & 0xff; // multiply by the generator 3
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();

const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);
const div = (a: number, b: number) => {
  if (b === 0) throw new Error('division by zero');
  return a === 0 ? 0 : EXP[(LOG[a]! + 255 - LOG[b]!) % 255]!;
};

export interface Point {
  x: number;
  y: Uint8Array;
}

export function splitSecret(secret: Uint8Array, needed: number, total: number): Point[] {
  if (!Number.isInteger(needed) || !Number.isInteger(total) || needed < 2 || total < needed || total > 10) throw new Error('Invalid card counts.');
  const points: Point[] = Array.from({ length: total }, (_, i) => ({ x: i + 1, y: new Uint8Array(secret.length) }));
  for (let b = 0; b < secret.length; b++) {
    const coeffs = [secret[b]!, ...randomBytes(needed - 1)];
    for (const p of points) {
      let acc = 0;
      for (let c = coeffs.length - 1; c >= 0; c--) acc = mul(acc, p.x) ^ coeffs[c]!; // Horner
      p.y[b] = acc;
    }
  }
  return points;
}

export function combinePoints(points: Point[]): Uint8Array {
  const xs = new Set(points.map((p) => p.x));
  if (xs.size !== points.length || points.length === 0) throw new Error('Cards must be different.');
  const len = points[0]!.y.length;
  const out = new Uint8Array(len);
  for (let b = 0; b < len; b++) {
    let acc = 0;
    for (const pi of points) {
      let term = pi.y[b]!;
      for (const pj of points) if (pj !== pi) term = mul(term, div(pj.x, pi.x ^ pj.x));
      acc ^= term;
    }
    out[b] = acc;
  }
  return out;
}

// ------------------------------------------------------------------ card codes

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O, U: nothing to mix up when copying by hand
const VERSION = 0xa1;

function crc32(buf: Uint8Array): number {
  let c = ~0 >>> 0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(text: string): Uint8Array {
  const clean = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('typo');
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

export interface Card {
  needed: number;
  x: number;
  setId: string; // 4 hex characters, the same on every card of one split
  y: Uint8Array;
}

export function encodeCard(c: Card): string {
  const head = Uint8Array.from([VERSION, c.needed, c.x, ...Buffer.from(c.setId, 'hex')]);
  const body = Uint8Array.from([...head, ...c.y]);
  const crc = crc32(body);
  const all = Uint8Array.from([...body, (crc >>> 24) & 255, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255]);
  return (toBase32(all).match(/.{1,5}/g) ?? []).join('-');
}

export type CardError = 'typo' | 'mixed' | 'few' | 'wrong';
export class CardsError extends Error {
  constructor(
    public readonly code: CardError,
    public readonly needed?: number,
    public readonly have?: number,
  ) {
    super(code);
  }
}

export function decodeCard(code: string): Card {
  let all: Uint8Array;
  try {
    all = fromBase32(code);
  } catch {
    throw new CardsError('typo');
  }
  if (all.length < 10 || all[0] !== VERSION) throw new CardsError('typo');
  const body = all.slice(0, all.length - 4);
  const crc = ((all[all.length - 4]! << 24) | (all[all.length - 3]! << 16) | (all[all.length - 2]! << 8) | all[all.length - 1]!) >>> 0;
  if (crc32(body) !== crc) throw new CardsError('typo');
  return { needed: body[1]!, x: body[2]!, setId: Buffer.from(body.slice(3, 5)).toString('hex'), y: body.slice(5) };
}

export function makeCards(secret: string, needed: number, total: number): { setId: string; codes: string[] } {
  const setId = randomBytes(2).toString('hex');
  const points = splitSecret(Buffer.from(secret, 'utf8'), needed, total);
  return { setId, codes: points.map((p) => encodeCard({ needed, x: p.x, setId, y: p.y })) };
}

/** Rebuilds the passphrase from typed codes (one per line, or separated by spaces/commas). */
export function passphraseFromCodes(lines: string[]): string {
  const codes = lines.map((l) => l.trim()).filter(Boolean);
  if (codes.length === 0) throw new CardsError('few', undefined, 0);
  const cards = codes.map(decodeCard);
  const first = cards[0]!;
  if (cards.some((c) => c.setId !== first.setId || c.needed !== first.needed || c.y.length !== first.y.length)) throw new CardsError('mixed');
  const distinct = [...new Map(cards.map((c) => [c.x, c])).values()];
  if (distinct.length < first.needed) throw new CardsError('few', first.needed, distinct.length);
  const secret = combinePoints(distinct.slice(0, first.needed).map((c) => ({ x: c.x, y: c.y })));
  return Buffer.from(secret).toString('utf8');
}
