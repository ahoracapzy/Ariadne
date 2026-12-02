import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Vault } from '../shared/schema';

export type SaveState = 'saved' | 'saving' | 'error';

interface VaultCtx {
  vault: Vault;
  /** Applies a change and saves it shortly after. Ignored while the app is read-only. */
  edit: (fn: (v: Vault) => Vault) => void;
  /** Swaps in a whole vault (after importing a backup). */
  replace: (v: Vault) => void;
  flush: () => Promise<void>;
  saveState: SaveState;
  saveError: string | null;
  readOnly: boolean;
}

const Ctx = createContext<VaultCtx | null>(null);

/** Like useVault, but returns null outside the provider (for screens shown before the guide is open). */
export function useVaultOptional(): VaultCtx | null {
  return useContext(Ctx);
}

export function useVault(): VaultCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useVault outside provider');
  return c;
}

export function VaultProvider({ initial, readOnly, children }: { initial: Vault; readOnly: boolean; children: ReactNode }) {
  const [vault, setVault] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const latest = useRef(initial);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const run = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const snapshot = latest.current;
      try {
        const r = await window.ariadne.vault.save(snapshot);
        if (r.ok) {
          setSaveError(null);
          if (latest.current === snapshot) setSaveState('saved');
        } else {
          setSaveState('error');
          setSaveError(r.error ?? 'Could not save.');
        }
      } catch (e) {
        setSaveState('error');
        setSaveError((e as Error).message);
      }
    });
    return chain.current;
  }, []);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    await run();
  }, [run]);

  const edit = useCallback(
    (fn: (v: Vault) => Vault) => {
      if (readOnly) return;
      const next = { ...fn(latest.current), updatedAt: new Date().toISOString() };
      latest.current = next;
      setVault(next);
      setSaveState('saving');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void run(), 300);
    },
    [readOnly, run],
  );

  const replace = useCallback((v: Vault) => {
    latest.current = v;
    setVault(v);
    setSaveState('saved');
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const value = useMemo(() => ({ vault, edit, replace, flush, saveState, saveError, readOnly }), [vault, edit, replace, flush, saveState, saveError, readOnly]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
