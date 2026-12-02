import type { UpdateStatus } from '../../shared/update';
import { useT } from '../i18n';
import { Icon, Logo } from '../icons';
import { Button, Dialog, useToast } from '../ui';
import { UpdateAction } from './UpdateActions';

/** Shown instead of the app once the grace period is over. The guide stays safe on disk; only the update opens it again. */
export function UpdateGate({ status }: { status: UpdateStatus }) {
  const t = useT();
  const toast = useToast();
  const copy = async () => {
    const r = await window.ariadne.vault.saveRawCopy();
    if (r.ok) toast(t('gate.copyDone'));
    else if (r.error === 'none') toast(t('gate.copyNone'));
    else if (r.error !== 'cancelled') toast(t('gate.copyErr'), 'error');
  };
  return (
    <main className="lock-screen" data-annot="update-gate">
      <div className="lock-card">
        <Logo size={40} />
        <h1 className="display-sm">{t('gate.title')}</h1>
        <p className="muted">{t('gate.body', { v: status.latestVersion ?? '' })}</p>
        {status.notes.length > 0 && (
          <ul className="notes">
            {status.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <UpdateAction />
        <p className="fine">
          <Icon name="shield" size={14} /> {t('gate.safe')}
        </p>
        <Button variant="ghost" icon="download" onClick={() => void copy()}>
          {t('gate.copy')}
        </Button>
      </div>
    </main>
  );
}

/** Opens every other day during the grace period, once per day at most. */
export function UpdateReminder({ status, onDone }: { status: UpdateStatus; onDone: (s: UpdateStatus) => void }) {
  const t = useT();
  const days = status.daysUntilEnforce ?? 0;
  const close = async () => onDone(await window.ariadne.update.ackPrompt());
  return (
    <Dialog
      title={t('u.dlgTitle')}
      onClose={() => void close()}
      footer={
        <Button variant="ghost" onClick={() => void close()}>
          {t('u.later')}
        </Button>
      }
    >
      <div data-annot="update-reminder">
        <p>{days <= 1 ? t('u.dlgLast', { v: status.latestVersion ?? '' }) : t('u.dlgBody', { v: status.latestVersion ?? '', n: days })}</p>
        {status.notes.length > 0 && (
          <ul className="notes">
            {status.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <UpdateAction />
        <p className="fine">
          <Icon name="shield" size={14} /> {t('gate.safe')}
        </p>
      </div>
    </Dialog>
  );
}
