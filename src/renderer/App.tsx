import { useCallback, useEffect, useRef, useState } from 'react';
import { matchLocale, type Lang } from '../shared/i18n';
import type { Vault } from '../shared/schema';
import { SECTION_LIST } from '../shared/sections';
import type { UpdateStatus } from '../shared/update';
import { I18nProvider, useT } from './i18n';
import { UpdateAction, UpdateChip } from './components/UpdateActions';
import { UpdateGate, UpdateReminder } from './components/UpdateGate';
import { Icon, Logo, type IconName } from './icons';
import type { Route } from './routes';
import { Dashboard } from './screens/Dashboard';
import { LegacyScreen } from './screens/LegacyScreen';
import { ExportScreen } from './screens/ExportScreen';
import { Guide } from './screens/Guide';
import { SectionScreen } from './screens/SectionScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { Unlock } from './screens/Unlock';
import { Welcome } from './screens/Welcome';
import { useVault, VaultProvider } from './store';
import { Button, ToastProvider } from './ui';

type Phase =
  | { k: 'boot' }
  | { k: 'welcome' }
  | { k: 'locked'; retryAfterMs: number }
  | { k: 'ready'; vault: Vault; encrypted: boolean }
  | { k: 'error'; message: string };

interface Info {
  version: string;
  platform: string;
  dataDir: string;
  collapsed: boolean;
}

function applyTheme(theme: 'system' | 'light' | 'dark'): void {
  if (theme === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

/** Loads the basics (language, version), then renders the app in the right language. */
export function App() {
  const [boot, setBoot] = useState<{ info: Info; lang: Lang } | null>(null);
  useEffect(() => {
    void window.ariadne.info().then((i) => setBoot({ info: { version: i.version, platform: i.platform, dataDir: i.dataDir, collapsed: i.prefs.sidebarCollapsed ?? false }, lang: i.prefs.language ?? matchLocale(i.systemLocale) }));
  }, []);
  if (!boot) return <div className="boot" aria-busy="true" />;
  return (
    <I18nProvider initial={boot.lang}>
      <ToastProvider>
        <Root info={boot.info} />
      </ToastProvider>
    </I18nProvider>
  );
}

function Root({ info }: { info: Info }) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ k: 'boot' });
  const [update, setUpdate] = useState<UpdateStatus | null>(null);

  const start = useCallback(async () => {
    try {
      const [s, u] = await Promise.all([window.ariadne.vault.state(), window.ariadne.update.status()]);
      setUpdate(u);
      if (u.level === 'required') return; // the update screen takes over, nothing of the guide is opened
      if (s.phase === 'none') return setPhase({ k: 'welcome' });
      if (s.phase === 'locked') return setPhase({ k: 'locked', retryAfterMs: s.retryAfterMs });
      const r = await window.ariadne.vault.load();
      if (!r.ok || !r.data) return setPhase({ k: 'error', message: t('err.open') });
      setPhase({ k: 'ready', vault: r.data, encrypted: s.encrypted });
    } catch (e) {
      setPhase({ k: 'error', message: (e as Error).message });
    }
  }, [t]);

  useEffect(() => {
    void start();
    return window.ariadne.update.onChange(setUpdate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase.k === 'ready') applyTheme(phase.vault.settings.theme);
    else applyTheme('system');
  }, [phase]);

  const readOnly = update?.level === 'required';

  // Once the grace period is over, only the update screen is shown until the app is updated.
  if (update?.level === 'required') return <UpdateGate status={update} />;

  return (
    <>
      {update?.promptDue && phase.k !== 'boot' && <UpdateReminder status={update} onDone={setUpdate} />}
      {phase.k === 'boot' && <div className="boot" aria-busy="true" />}
      {phase.k === 'error' && (
        <main className="lock-screen">
          <div className="lock-card">
            <Logo size={40} />
            <h1 className="display-sm">{t('err.title')}</h1>
            <p className="muted">{phase.message}</p>
            <Button variant="primary" onClick={() => void start()}>
              {t('err.retry')}
            </Button>
          </div>
        </main>
      )}
      {phase.k === 'welcome' && <Welcome onDone={(vault, encrypted) => setPhase({ k: 'ready', vault, encrypted })} />}
      {phase.k === 'locked' && <Unlock retryAfterMs={phase.retryAfterMs} onUnlocked={(vault, encrypted) => setPhase({ k: 'ready', vault, encrypted })} onErased={() => setPhase({ k: 'welcome' })} />}
      {phase.k === 'ready' && (
        <VaultProvider initial={phase.vault} readOnly={readOnly}>
          <Shell
            encrypted={phase.encrypted}
            setEncrypted={(e) => setPhase({ ...phase, encrypted: e })}
            info={info}
            update={update}
            onLocked={(retry) => setPhase({ k: 'locked', retryAfterMs: retry })}
            onErased={() => setPhase({ k: 'welcome' })}
            onCheck={async () => setUpdate(await window.ariadne.update.checkNow())}
          />
        </VaultProvider>
      )}
    </>
  );
}

interface ShellProps {
  encrypted: boolean;
  setEncrypted: (v: boolean) => void;
  info: Info;
  update: UpdateStatus | null;
  onLocked: (retryAfterMs: number) => void;
  onErased: () => void;
  onCheck: () => Promise<void>;
}

function Shell({ encrypted, setEncrypted, info, update, onLocked, onErased, onCheck }: ShellProps) {
  const t = useT();
  const { vault, flush, saveState, saveError, readOnly } = useVault();
  const [route, setRoute] = useState<Route>({ name: 'overview' });
  const [dismissed, setDismissed] = useState(false);
  const [collapsed, setCollapsed] = useState(info.collapsed);
  const main = useRef<HTMLElement>(null);

  // A narrow window (for example one parked in a corner of the screen) folds the menu to icons.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const apply = () => mq.matches && setCollapsed(true);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const toggleMenu = () => {
    setCollapsed((c) => {
      void window.ariadne.setPrefs({ sidebarCollapsed: !c });
      return !c;
    });
  };

  const lock = useCallback(async () => {
    await flush();
    await window.ariadne.vault.lock();
    onLocked(0);
  }, [flush, onLocked]);

  // Lock after a period of inactivity.
  useEffect(() => {
    const minutes = vault.settings.autoLockMinutes;
    if (!encrypted || minutes <= 0) return;
    let timer = window.setTimeout(() => void lock(), minutes * 60_000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void lock(), minutes * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [encrypted, vault.settings.autoLockMinutes, lock]);

  const go = (r: Route) => {
    setRoute(r);
    main.current?.scrollTo({ top: 0 });
  };
  const isOn = (r: Route) => route.name === r.name && (route.name !== 'section' || (r.name === 'section' && route.id === r.id));

  const navItem = (r: Route, label: string, icon: IconName, count?: number, annot?: string) => (
    <li key={label}>
      <button type="button" className={`nav-item${isOn(r) ? ' on' : ''}`} onClick={() => go(r)} aria-current={isOn(r) ? 'page' : undefined} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} data-annot={annot}>
        <Icon name={icon} size={19} />
        <span className="nav-text">{label}</span>
        {count !== undefined && count > 0 && <span className="count">{count}</span>}
      </button>
    </li>
  );

  return (
    <div className={`app${collapsed ? ' collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <Logo size={30} />
          <div className="brand-text">
            <strong>Ariadne</strong>
            <small>{t('n.version', { v: info.version })}</small>
          </div>
          <button type="button" className="menu-toggle" onClick={toggleMenu} aria-label={collapsed ? t('n.show') : t('n.hide')} title={collapsed ? t('n.show') : t('n.hide')} aria-expanded={!collapsed} data-annot="menu-toggle">
            <Icon name={(collapsed ? 'right' : 'left') as IconName} size={16} className="flip-rtl" />
          </button>
        </div>
        <nav aria-label="Main">
          <ul className="nav">
            {navItem({ name: 'overview' }, t('n.overview'), 'overview')}
            {navItem({ name: 'guide' }, t('n.guide'), 'guide', undefined, 'nav-guide')}
          </ul>
          <p className="nav-label">{t('n.yourGuide')}</p>
          <ul className="nav" data-annot="nav-sections">
            {SECTION_LIST.map((s) => navItem({ name: 'section', id: s.id }, t(`s.${s.id}.t`), s.id, vault.sections[s.id].length))}
          </ul>
          <p className="nav-label">{t('n.tools')}</p>
          <ul className="nav">
            {navItem({ name: 'legacy' }, t('n.legacy'), 'shield')}
            {navItem({ name: 'export' }, t('n.export'), 'export')}
            {navItem({ name: 'settings' }, t('n.settings'), 'settings')}
          </ul>
        </nav>
        <div className="side-foot">
          {update && update.level !== 'none' && (!update.showNotice || dismissed) && (
            <UpdateChip version={update.latestVersion ?? ''} />
          )}
          <span className={`save save-${saveState}`} role="status" title={saveError ?? undefined} data-annot="save-state">
            <span className="save-dot" />
            <span className="nav-text">{saveState === 'saved' ? t('n.saved') : saveState === 'saving' ? t('n.saving') : t('n.notSaved')}</span>
          </span>
          {encrypted && (
            <button type="button" className="chip" onClick={() => void lock()} title={t('n.lock')} aria-label={t('n.lock')} data-annot="lock-button">
              <Icon name="lock" size={14} /> <span className="nav-text">{t('n.lock')}</span>
            </button>
          )}
        </div>
      </aside>

      <main className="main" ref={main}>
        {readOnly && update && (
          <div className="banner-required" role="alert" data-annot="required-banner">
            <Icon name="alert" size={20} />
            <div>
              <strong>{t('ro.title')}</strong>
              <p>{t('ro.body', { v: update.latestVersion ?? '' })}</p>
            </div>
            <UpdateAction />
          </div>
        )}
        {route.name === 'overview' && <Dashboard go={go} update={update} updateDismissed={dismissed} onDismissUpdate={() => setDismissed(true)} />}
        {route.name === 'guide' && <Guide go={go} />}
        {route.name === 'section' && <SectionScreen key={route.id} id={route.id} />}
        {route.name === 'legacy' && <LegacyScreen />}
        {route.name === 'export' && <ExportScreen />}
        {route.name === 'settings' && <SettingsScreen encrypted={encrypted} onEncryptedChange={setEncrypted} update={update} version={info.version} dataDir={info.dataDir} onErased={onErased} onCheck={onCheck} />}
      </main>
    </div>
  );
}
