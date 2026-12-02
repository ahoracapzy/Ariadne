import type { UpdateStatus } from '../../shared/update';
import { useLang } from '../i18n';
import { Icon } from '../icons';
import { Button } from '../ui';
import { UpdateAction } from './UpdateActions';

/** The box that shows the notes of a new version for the first days after it is published. */
export function UpdateBox({ status, onDismiss }: { status: UpdateStatus; onDismiss: () => void }) {
  const { t, lang } = useLang();
  const date = status.enforceAt ? new Date(status.enforceAt).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <section className="update-box" aria-label={t('u.title', { v: status.latestVersion ?? '' })} data-annot="update-box">
      <div className="update-icon">
        <Icon name="download" size={22} />
      </div>
      <div className="update-main">
        <h2>{status.title ?? t('u.title', { v: status.latestVersion ?? '' })}</h2>
        <p className="muted">{t('u.you', { cur: status.currentVersion, latest: status.latestVersion ?? '' })}</p>
        {status.notes.length > 0 && (
          <ul className="notes">
            {status.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {status.enforceAt && (
          <p className="update-deadline" data-annot="update-deadline">
            {t('u.deadline', { date })}
          </p>
        )}
      </div>
      <div className="update-actions">
        <UpdateAction />
        <Button variant="ghost" onClick={onDismiss}>
          {t('u.later')}
        </Button>
      </div>
    </section>
  );
}
