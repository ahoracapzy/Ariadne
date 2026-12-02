/** Platform tools that let a trusted person get in through the official door. Texts live in the locale files (lg.<id>.*). */
export const LEGACY_TOOLS = ['apple', 'google', 'meta', 'passwords'] as const;
export type LegacyToolId = (typeof LEGACY_TOOLS)[number];
