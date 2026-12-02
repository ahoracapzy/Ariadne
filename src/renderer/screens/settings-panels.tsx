import { useCallback, useEffect, useState } from 'react';
import { FamilyKeysDialog } from '../components/FamilyKeys';
import { useLang } from '../i18n';
import { Icon } from '../icons';
import { useVault } from '../store';
import { Badge, Button, useToast } from '../ui';

/** Where things are, so a person who finds the file knows what to do. Printed on the cover. */
export function AccessPanel() {
  const { t } = useLang();
  const { vault, edit, readOnly } = useVault();
  const a = vault.access ?? { where: '', keeper: '', helper: '' };
  const set = (patch: Partial<typeof a>) => edit((v) => ({ ...v, access: { where: '', keeper: '', helper: '', ...v.access, ...patch } }));
  const fields = [
    ['where', 'ac.where', 'ac.where.p'],
    ['keeper', 'ac.keeper', 'ac.keeper.p'],
    ['helper', 'ac.helper', 'ac.helper.p'],
  ] as const;
  return (
    <section className="panel" data-annot="access-panel">
      <h2>{t('ac.title')}</h2>
      <p className="muted">{t('ac.body')}</p>
      <div className="form-grid">
        {fields.map(([key, label, ph]) => (
          <label className="field" key={key}>
            <span className="field-label">{t(label)}</span>
            <input className="input" value={a[key]} maxLength={160} disabled={readOnly} placeholder={t(ph)} onChange={(e) => set({ [key]: e.target.value })} />
          </label>
        ))}
      </div>
    </section>
  );
}

/** Splits the passphrase into printable cards (only when the guide is protected by one). */
export function FamilyKeysPanel() {
  const { t, lang } = useLang();
  const { vault, edit, readOnly } = useVault();
  const [open, setOpen] = useState(false);
  const made = vault.familyKeys;
  return (
    <section className="panel" data-annot="family-keys-panel">
      <h2>{t('fk.title')}</h2>
      <p className="muted">{t('fk.body')}</p>
      {made && (
        <p>
          <Badge tone="ok">{t('fk.made', { date: new Date(made.createdAt).toLocaleDateString(lang), k: made.needed, n: made.total })}</Badge>
        </p>
      )}
      <div className="row-gap">
        <Button icon="shield" disabled={readOnly} onClick={() => setOpen(true)}>
          {t('fk.btn')}
        </Button>
      </div>
      {open && (
        <FamilyKeysDialog
          onClose={() => setOpen(false)}
          onMade={(needed, total) => edit((v) => ({ ...v, familyKeys: { createdAt: new Date().toISOString(), needed, total } }))}
        />
      )}
    </section>
  );
}

/** Keeps a fresh copy of the guide in a folder the person chose. */
export function BackupPanel({ encrypted }: { encrypted: boolean }) {
  const { t, lang } = useLang();
  const toast = useToast();
  const { flush } = useVault();
  const [st, setSt] = useState<{ dir: string | null; lastAt: string | null; lastError: string | null } | null>(null);
  const refresh = useCallback(() => void window.ariadne.backup.status().then(setSt), []);
  useEffect(refresh, [refresh]);

  const choose = async () => {
    await flush();
    const r = await window.ariadne.backup.choose();
    if (!r.ok && r.error !== 'cancelled') toast(t('ab.failed'), 'error');
    else if (r.ok) toast(t('ab.done'));
    refresh();
  };
  const now = async () => {
    await flush();
    const r = await window.ariadne.backup.now();
    toast(r.ok ? t('ab.done') : t('ab.failed'), r.ok ? 'info' : 'error');
    refresh();
  };
  const stop = async () => {
    await window.ariadne.backup.stop();
    refresh();
  };

  return (
    <section className="panel" data-annot="backup-panel">
      <h2>{t('ab.title')}</h2>
      <p className="muted">{t('ab.body')}</p>
      <p>{st?.dir ? <code className="path" dir="ltr">{t('ab.set', { dir: st.dir })}</code> : <Badge tone="warn">{t('ab.none')}</Badge>}</p>
      {st?.lastAt && <p className="fine">{t('ab.last', { when: new Date(st.lastAt).toLocaleString(lang) })}</p>}
      {st?.lastError && (
        <p className="field-error" role="alert">
          <Icon name="alert" size={16} /> {t('ab.err', { err: st.lastError })}
        </p>
      )}
      {st?.dir && !encrypted && (
        <p className="fine">
          <Icon name="alert" size={14} /> {t('ab.plain')}
        </p>
      )}
      <div className="row-gap">
        <Button icon="download" onClick={() => void choose()}>
          {st?.dir ? t('ab.change') : t('ab.choose')}
        </Button>
        {st?.dir && (
          <>
            <Button icon="refresh" onClick={() => void now()}>
              {t('ab.now')}
            </Button>
            <Button variant="ghost" onClick={() => void stop()}>
              {t('ab.stop')}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
