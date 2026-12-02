import type { Lang } from './i18n';
import type { Vault } from './schema';
import type { InstallState, UpdateStatus } from './update';

export type VaultState =
  | { phase: 'none' }
  | { phase: 'locked'; retryAfterMs: number }
  | { phase: 'ready'; encrypted: boolean };

export interface AppPrefs {
  language?: Lang;
  sidebarCollapsed?: boolean;
  backupDir?: string;
}

export interface Result<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ExportOptions {
  sections: string[];
  paperSize: 'A4' | 'Letter';
}

export interface AriadneApi {
  info(): Promise<{ version: string; platform: string; dataDir: string; systemLocale: string; prefs: AppPrefs }>;
  setPrefs(patch: Partial<AppPrefs>): Promise<AppPrefs>;
  vault: {
    state(): Promise<VaultState>;
    create(vault: Vault, passphrase: string | null): Promise<Result>;
    unlock(passphrase: string): Promise<Result<{ retryAfterMs?: number }>>;
    load(): Promise<Result<Vault>>;
    save(vault: Vault): Promise<Result>;
    lock(): Promise<void>;
    /** Copies the file as it is on disk, without unlocking. Works while an update is required. */
    saveRawCopy(): Promise<Result<{ path: string }>>;
    unlockWithCards(codes: string[]): Promise<Result<{ needed?: number; have?: number; retryAfterMs?: number }>>;
    makeFamilyKeys(opts: { passphrase: string; needed: number; total: number }): Promise<Result<{ path: string }>>;
    setPassphrase(passphrase: string): Promise<Result>;
    removePassphrase(currentPassphrase: string): Promise<Result>;
    exportBackup(): Promise<Result<{ encrypted: boolean; path: string }>>;
    importBackup(passphrase?: string): Promise<Result<{ needsPassphrase?: boolean; vault?: Vault }>>;
    exportPdf(options: ExportOptions): Promise<Result<{ path: string }>>;
    exportCalendar(): Promise<Result<{ path: string }>>;
    exportDates(): Promise<Result<{ path: string; count: number }>>;
    wipe(): Promise<Result>;
  };
  backup: {
    status(): Promise<{ dir: string | null; lastAt: string | null; lastError: string | null }>;
    choose(): Promise<Result>;
    stop(): Promise<Result>;
    now(): Promise<Result>;
  };
  update: {
    status(): Promise<UpdateStatus>;
    checkNow(): Promise<UpdateStatus>;
    openDownload(): Promise<Result>;
    /** The reminder box was shown. It will not open again for two days. */
    ackPrompt(): Promise<UpdateStatus>;
    onChange(cb: (s: UpdateStatus) => void): () => void;
    /** Downloads the announced version inside the app. */
    install(): Promise<Result>;
    installState(): Promise<InstallState>;
    /** Closes the app and installs the downloaded version. */
    restart(): Promise<Result>;
    onInstall(cb: (s: InstallState) => void): () => void;
  };
}

declare global {
  interface Window {
    ariadne: AriadneApi;
  }
}
