import { wordlist } from '@scure/bip39/wordlists/english.js';

export type SecretKind = 'recovery-phrase' | 'private-key' | 'card-number' | 'password';

export interface SecretFinding {
  kind: SecretKind;
  title: string;
  message: string;
}

const WORDS = new Set<string>(wordlist);

const PASSWORD_STOP = new Set([
  'in', 'on', 'at', 'is', 'are', 'stored', 'kept', 'saved', 'written', 'with', 'the', 'my', 'a', 'an', 'under', 'inside', 'hidden',
  'known', 'same', 'see', 'ask', 'from', 'managed', 'manager', 'by', 'to', 'for', 'and', 'or', 'not', 'none', 'no', 'unknown', 'it', 'this', 'that',
]);

function luhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

/** Longest run of consecutive words that all belong to the BIP-39 list. */
function longestWordlistRun(text: string): number {
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  let best = 0;
  let run = 0;
  for (const t of tokens) {
    if (WORDS.has(t)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

/**
 * Looks for things that should never be written in a handover guide. This is a
 * best-effort helper that only warns; it never blocks saving and never leaves the device.
 */
export function detectSecrets(text: string): SecretFinding[] {
  const out: SecretFinding[] = [];
  if (!text || text.length < 8) return out;

  if (longestWordlistRun(text) >= 12) {
    out.push({
      kind: 'recovery-phrase',
      title: 'This looks like a recovery phrase',
      message: 'A guide should say where the phrase is kept, not what it is. Anyone who reads this file or its printout could take everything.',
    });
  }

  if (/\b(?:0x)?[0-9a-fA-F]{64}\b/.test(text) || /\b[5KL][1-9A-HJ-NP-Za-km-z]{50,51}\b/.test(text) || /\b[xyzt]prv[1-9A-HJ-NP-Za-km-z]{90,}\b/.test(text) || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) {
    out.push({
      kind: 'private-key',
      title: 'This looks like a private key',
      message: 'Do not keep keys here. Write where the key or the wallet backup is stored instead.',
    });
  }

  for (const m of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) {
      out.push({
        kind: 'card-number',
        title: 'This looks like a card number',
        message: 'Say which card and where it is kept. The number itself does not belong in this guide.',
      });
      break;
    }
  }

  for (const m of text.matchAll(/\b(password|passcode|passphrase|pwd|pin|puk|cvv|cvc)\b\s*(?:is|=|:|-)\s*(\S+)/gi)) {
    const next = (m[2] ?? '').toLowerCase().replace(/[^a-z]/g, '');
    if (!PASSWORD_STOP.has(next) && (m[2] ?? '').length >= 3) {
      out.push({
        kind: 'password',
        title: 'This looks like a written-out password or PIN',
        message: 'Write where it is kept, for example "in the password manager" or "in the sealed envelope in the safe".',
      });
      break;
    }
  }

  return out;
}
