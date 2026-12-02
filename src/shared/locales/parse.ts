/** Translation files are plain "key = text" lines, one per string. Lines starting with # are comments. */
export function parseCatalog(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(' = ');
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 3);
  }
  return out;
}
