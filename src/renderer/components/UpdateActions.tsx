import { useEffect, useState } from 'react';
import type { InstallState } from '../../shared/update';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useVaultOptional } from '../store';
import { Button, useToast } from '../ui';

export function useInstallState(): InstallState | null {
  const [s, setS] = useState<InstallState | null>(null);
  useEffect(() => {
    let alive = true;
    void window.ariadne.update.installState().then((x) => alive && setS(x));
    const off = window.ariadne.update.onInstall(setS);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return s;
}

/** Everything the buttons need: what to show, and what to do when clicked. */
function useUpdateActions() {
  const t = useT();
  const toast = useToast();
  const vault = useVaultOptional();
  const state = useInstallState();
  const manual = async () => {
    const r = await window.ariadne.update.openDownload();
    if (!r.ok) toast(t('u.openErr'), 'error');
  };
  const install = async () => {
    await window.ariadne.update.install(); // progress and errors arrive as state changes
  };
  const restart = async () => {
    await vault?.flush(); // the guide is written to disk before the app closes
    await window.ariadne.update.restart();
  };
  return { state, manual, install, restart };
}

/** The main update button: installs inside the app when it can, otherwise opens the download page. */
export function UpdateAction() {
  const t = useT();
  const { state: s, manual, install, restart } = useUpdateActions();
  if (!s) return null;
  if (!s.supported) {
    return (
      <Button variant="primary" icon="download" onClick={() => void manual()}>
        {t('u.get')}
      </Button>
    );
  }
  if (s.phase === 'checking') {
    return (
      <Button variant="primary" disabled>
        {t('u.checking')}
      </Button>
    );
  }
  if (s.phase === 'downloading') {
    return (
      <div className="progress-wrap" role="status">
        <progress value={s.percent} max={100} aria-label={t('u.downloading', { p: s.percent })} />
        <span>{t('u.downloading', { p: s.percent })}</span>
      </div>
    );
  }
  if (s.phase === 'ready') {
    return (
      <div className="progress-wrap">
        <Button variant="primary" icon="refresh" onClick={() => void restart()}>
          {t('u.restart')}
        </Button>
        <span className="fine">{t('u.restartHint')}</span>
      </div>
    );
  }
  return (
    <div className="progress-wrap">
      <Button variant="primary" icon="download" onClick={() => void install()}>
        {t('u.install')}
      </Button>
      {s.phase === 'error' && (
        <p className="update-error" role="alert">
          {t('u.failed', { err: s.error ?? '' })}{' '}
          <button type="button" className="link-btn" onClick={() => void manual()}>
            {t('u.manual')}
          </button>
        </p>
      )}
    </div>
  );
}

/** The small button in the side menu. */
export function UpdateChip({ version }: { version: string }) {
  const t = useT();
  const { state: s, manual, install, restart } = useUpdateActions();
  const label = s?.phase === 'downloading' ? t('u.downloading', { p: s.percent }) : s?.phase === 'ready' ? t('u.restart') : s?.phase === 'checking' ? t('u.checking') : t('n.update', { v: version });
  const click = () => {
    if (!s || !s.supported) return void manual();
    if (s.phase === 'ready') return void restart();
    if (s.phase === 'idle' || s.phase === 'error') return void install();
  };
  return (
    <button type="button" className="chip chip-update" onClick={click} title={label} aria-label={label}>
      <Icon name="download" size={14} /> <span className="nav-text">{label}</span>
    </button>
  );
}
