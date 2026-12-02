import { useState } from 'react';
import { SECTION_LIST } from '../../shared/sections';
import { PassphraseDialog } from '../components/PassphraseDialog';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useVault } from '../store';
import { Button, ConfirmDialog, PageHeader, useToast } from '../ui';

export function ExportScreen() {
  const t = useT();
  const { vault, edit, replace, readOnly } = useVault();
  const toast = useToast();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(SECTION_LIST.filter((s) => vault.sections[s.id].length > 0).map((s) => s.id)));
  const [paper, setPaper] = useState<'A4' | 'Letter'>(vault.settings.paperSize);
  const [busy, setBusy] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [needPass, setNeedPass] = useState(false);

  const toggle = (id: string) => setChosen((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const exportPdf = async () => {
    setBusy(true);
    const r = await window.ariadne.vault.exportPdf({ sections: [...chosen], paperSize: paper });
    setBusy(false);
    if (!r.ok) return r.error !== 'cancelled' ? toast(t('p.err'), 'error') : undefined;
    toast(t('p.saved'));
    edit((v) => ({ ...v, lastExportedAt: new Date().toISOString() }));
  };

  const backup = async () => {
    const r = await window.ariadne.vault.exportBackup();
    if (!r.ok) return r.error !== 'cancelled' ? toast(t('p.bkErr'), 'error') : undefined;
    toast(r.data?.encrypted ? t('p.bkEnc') : t('p.bkPlain'));
  };

  const finishImport = async (pass?: string): Promise<string | null> => {
    const r = await window.ariadne.vault.importBackup(pass);
    if (!r.ok) return r.error === 'cancelled' ? null : t('p.impErr');
    if (r.data?.needsPassphrase) { setNeedPass(true); return null; }
    if (r.data?.vault) { replace(r.data.vault); setNeedPass(false); toast(t('p.restored')); }
    return null;
  };

  const calendar = async () => {
    const r = await window.ariadne.vault.exportCalendar();
    if (!r.ok) return r.error !== 'cancelled' ? toast(t('p.calErr'), 'error') : undefined;
    toast(t('p.calDone'));
  };

  const dates = async () => {
    const r = await window.ariadne.vault.exportDates();
    if (!r.ok) return r.error === 'cancelled' ? undefined : toast(r.error === 'none' ? t('p.datesNone') : t('p.calErr'), r.error === 'none' ? 'info' : 'error');
    toast(t('p.datesDone'));
  };

  return (
    <div className="page">
      <PageHeader icon="export" title={t('p.title')} summary={t('p.sub')} />

      <section className="panel" data-annot="pdf-panel">
        <h2>{t('p.pdf')}</h2>
        <p className="muted">{t('p.pdfBody')}</p>
        <fieldset className="check-grid" data-annot="pdf-sections">
          <legend className="field-label">{t('p.include')}</legend>
          {SECTION_LIST.map((s) => {
            const n = vault.sections[s.id].length;
            return (
              <label key={s.id} className={`check${n === 0 ? ' off' : ''}`}>
                <input type="checkbox" checked={chosen.has(s.id) && n > 0} disabled={n === 0} onChange={() => toggle(s.id)} />
                <span>
                  {t(`s.${s.id}.t`)} <small>{n === 0 ? t('c.empty') : n}</small>
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="row-gap row-end">
          <label className="field field-inline">
            <span className="field-label">{t('p.paper')}</span>
            <select className="input" value={paper} onChange={(e) => setPaper(e.target.value as 'A4' | 'Letter')}>
              <option value="A4">{t('p.a4')}</option>
              <option value="Letter">{t('p.letter')}</option>
            </select>
          </label>
          <Button variant="primary" icon="download" disabled={busy || chosen.size === 0} onClick={() => void exportPdf()} data-annot="pdf-button">
            {t('p.save')}
          </Button>
        </div>
      </section>

      <div className="two-col">
        <section className="panel" data-annot="backup-panel">
          <h2>{t('p.backup')}</h2>
          <p className="muted">{t('p.backupBody')}</p>
          <div className="row-gap">
            <Button icon="download" onClick={() => void backup()}>
              {t('p.saveBackup')}
            </Button>
            <Button icon="upload" disabled={readOnly} onClick={() => setConfirmImport(true)}>
              {t('p.restore')}
            </Button>
          </div>
        </section>

        <section className="panel" data-annot="reminder-panel">
          <h2>{t('p.rem')}</h2>
          <p className="muted">{t('p.remBody')}</p>
          <div className="row-gap">
            <Button icon="calendar" onClick={() => void calendar()}>
              {t('p.cal')}
            </Button>
          </div>
          <p className="fine">
            <Icon name="info" size={14} /> {t('p.calNote')}
          </p>
          <div className="row-gap">
            <Button icon="calendar" data-annot="dates-btn" onClick={() => void dates()}>
              {t('p.dates')}
            </Button>
          </div>
          <p className="fine">
            <Icon name="info" size={14} /> {t('p.datesNote')}
          </p>
        </section>
      </div>

      {confirmImport && (
        <ConfirmDialog
          title={t('p.impTitle')}
          confirmLabel={t('p.impBtn')}
          danger
          onClose={() => setConfirmImport(false)}
          onConfirm={() => { setConfirmImport(false); void finishImport().then((e) => e && toast(e, 'error')); }}
          body={<p>{t('p.impBody')}</p>}
        />
      )}
      {needPass && (
        <PassphraseDialog
          title={t('p.encTitle')}
          intro={t('p.encBody')}
          confirmLabel={t('p.restoreBtn')}
          onClose={() => setNeedPass(false)}
          onSubmit={(p) => finishImport(p)}
        />
      )}
    </div>
  );
}
