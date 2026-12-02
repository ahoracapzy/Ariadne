import { useState } from 'react';
import type { UpdateStatus } from '../../shared/update';
import { PassphraseDialog } from '../components/PassphraseDialog';
import { UpdateAction } from '../components/UpdateActions';
import { AccessPanel, BackupPanel, FamilyKeysPanel } from './settings-panels';
import { LanguageSelect, useLang } from '../i18n';
import { MIN_PASSPHRASE } from '../limits';
import { useVault } from '../store';
import { Badge, Button, ConfirmDialog, PageHeader, useToast } from '../ui';

interface Props {
  encrypted: boolean;
  onEncryptedChange: (v: boolean) => void;
  update: UpdateStatus | null;
  version: string;
  dataDir: string;
  onErased: () => void;
  onCheck: () => Promise<void>;
}

type Dlg = null | 'set' | 'remove' | 'erase';

export function SettingsScreen({ encrypted, onEncryptedChange, update, version, dataDir, onErased, onCheck }: Props) {
  const { t, lang } = useLang();
  const { vault, edit, readOnly } = useVault();
  const toast = useToast();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [checking, setChecking] = useState(false);
  const setSetting = (patch: Partial<typeof vault.settings>) => edit((v) => ({ ...v, settings: { ...v.settings, ...patch } }));

  const check = async () => {
    setChecking(true);
    await onCheck();
    setChecking(false);
  };

  return (
    <div className="page">
      <PageHeader icon="settings" title={t('st.title')} summary={t('st.sub')} />

      <section className="panel">
        <h2>{t('st.about')}</h2>
        <label className="field">
          <span className="field-label">{t('st.nameOn')}</span>
          <input className="input" value={vault.ownerName} disabled={readOnly} maxLength={120} placeholder={t('w.fullName')} onChange={(e) => edit((v) => ({ ...v, ownerName: e.target.value }))} data-annot="name-field" />
        </label>
      </section>

      <section className="panel" data-annot="protection-panel">
        <div className="panel-title">
          <h2>{t('st.prot')}</h2>
          <Badge tone={encrypted ? 'ok' : 'warn'}>{encrypted ? t('st.enc') : t('st.noEnc')}</Badge>
        </div>
        <p className="muted">
          {encrypted ? t('st.encBody') : t('st.noEncBody')}
        </p>
        <div className="row-gap">
          <Button variant={encrypted ? 'secondary' : 'primary'} icon="lock" disabled={readOnly} onClick={() => setDlg('set')}>
            {encrypted ? t('st.change') : t('st.add')}
          </Button>
          {encrypted && (
            <Button disabled={readOnly} onClick={() => setDlg('remove')}>
              {t('st.remove')}
            </Button>
          )}
        </div>
        {encrypted && (
          <label className="field field-inline">
            <span className="field-label">{t('st.lockAfter')}</span>
            <select className="input" value={vault.settings.autoLockMinutes} disabled={readOnly} onChange={(e) => setSetting({ autoLockMinutes: Number(e.target.value) })}>
              <option value={0}>{t('st.never')}</option>
              <option value={1}>{t('st.min', { n: 1 })}</option>
              <option value={5}>{t('st.min', { n: 5 })}</option>
              <option value={15}>{t('st.min', { n: 15 })}</option>
              <option value={30}>{t('st.min', { n: 30 })}</option>
              <option value={60}>{t('st.hour')}</option>
            </select>
          </label>
        )}
      </section>

      <section className="panel">
        <h2>{t('st.look')}</h2>
        <div className="row-gap">
          <div className="field-inline">
            <LanguageSelect />
          </div>
          <label className="field field-inline">
            <span className="field-label">{t('st.theme')}</span>
            <select className="input" value={vault.settings.theme} disabled={readOnly} onChange={(e) => setSetting({ theme: e.target.value as 'system' | 'light' | 'dark' })}>
              <option value="system">{t('st.themeSys')}</option>
              <option value="light">{t('st.light')}</option>
              <option value="dark">{t('st.dark')}</option>
            </select>
          </label>
          <label className="field field-inline">
            <span className="field-label">{t('st.paper')}</span>
            <select className="input" value={vault.settings.paperSize} disabled={readOnly} onChange={(e) => setSetting({ paperSize: e.target.value as 'A4' | 'Letter' })}>
              <option value="A4">{t('p.a4')}</option>
              <option value="Letter">{t('p.letter')}</option>
            </select>
          </label>
        </div>
      </section>

      <section className="panel" data-annot="updates-panel">
        <div className="panel-title">
          <h2>{t('st.updates')}</h2>
          <Badge tone={update?.level === 'none' || !update ? 'ok' : 'warn'}>{!update?.configured ? t('st.off') : update.level === 'none' ? t('st.upToDate') : update.level === 'required' ? t('st.required') : t('st.available')}</Badge>
        </div>
        <p className="muted">
          {t('st.youHave', { v: version })}{' '}
          {update?.configured ? (update.lastCheckedAt ? t('st.lastChecked', { when: new Date(update.lastCheckedAt).toLocaleString(lang) }) : t('st.notChecked')) : t('st.noCheck')}
          {update?.lastError && update.configured && ` ${t('st.failed', { err: update.lastError })}`}
        </p>
        <p className="fine">{t('st.updExplain')}</p>
        <div className="row-gap">
          <Button icon="refresh" disabled={checking || !update?.configured} onClick={() => void check()}>
            {t('st.checkNow')}
          </Button>
          {update && update.level !== 'none' && <UpdateAction />}
        </div>
      </section>

      <AccessPanel />
      {encrypted && <FamilyKeysPanel />}
      <BackupPanel encrypted={encrypted} />

      <section className="panel">
        <h2>{t('st.data')}</h2>
        <p className="muted">{t('st.dataBody')}</p>
        <code className="path" dir="ltr">{dataDir}</code>
        <div className="row-gap">
          <Button variant="danger" icon="trash" onClick={() => setDlg('erase')}>
            {t('c.erase')}
          </Button>
        </div>
      </section>

      <section className="panel">
        <h2>{t('st.aboutTitle')}</h2>
        <p className="muted">{t('st.aboutBody', { v: version })}</p>
      </section>

      {dlg === 'set' && (
        <PassphraseDialog
          repeat
          title={encrypted ? t('st.change') : t('st.add')}
          intro={t('st.setIntro', { n: MIN_PASSPHRASE })}
          confirmLabel={t('st.savePass')}
          onClose={() => setDlg(null)}
          onSubmit={async (p) => {
            const r = await window.ariadne.vault.setPassphrase(p);
            if (!r.ok) return r.error ?? '';
            onEncryptedChange(true);
            setDlg(null);
            if (vault.familyKeys) {
              // The old cards open the old passphrase, so they would silently stop working. Say so and forget them.
              edit((v) => ({ ...v, familyKeys: undefined }));
              toast(t('fk.stale'));
            } else {
              toast(t('st.nowEnc'));
            }
            return null;
          }}
        />
      )}
      {dlg === 'remove' && (
        <PassphraseDialog
          title={t('st.rmTitle')}
          intro={t('st.rmIntro')}
          confirmLabel={t('st.remove')}
          onClose={() => setDlg(null)}
          onSubmit={async (p) => {
            const r = await window.ariadne.vault.removePassphrase(p);
            if (!r.ok) return t('c.wrongPass');
            onEncryptedChange(false);
            edit((v) => ({ ...v, familyKeys: undefined }));
            setDlg(null);
            toast(t('st.rmDone'));
            return null;
          }}
        />
      )}
      {dlg === 'erase' && (
        <ConfirmDialog
          title={t('st.eraseTitle')}
          danger
          requireText="ERASE"
          confirmLabel={t('c.erase')}
          onClose={() => setDlg(null)}
          onConfirm={async () => {
            await window.ariadne.vault.wipe();
            onErased();
          }}
          body={<p>{t('st.eraseBody')}</p>}
        />
      )}
    </div>
  );
}
