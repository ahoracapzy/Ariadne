import { LEGACY_TOOLS } from '../../shared/legacy';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useVault } from '../store';
import { PageHeader } from '../ui';

/** Platform legacy tools (Apple, Google, ...): which ones are set up, who was chosen, where the key is kept. */
export function LegacyScreen() {
  const t = useT();
  const { vault, edit, readOnly } = useVault();
  const set = (id: string, patch: { done?: boolean; who?: string; where?: string }) =>
    edit((v) => ({ ...v, legacy: { ...v.legacy, [id]: { done: false, ...v.legacy?.[id], ...patch } } }));

  return (
    <div className="page">
      <PageHeader icon="shield" title={t('lg.title')} summary={t('lg.sub')} />
      {LEGACY_TOOLS.map((id) => {
        const item = vault.legacy?.[id];
        return (
          <section className="panel" key={id} data-annot={`legacy-${id}`}>
            <h2>{t(`lg.${id}.t`)}</h2>
            <p className="muted">{t(`lg.${id}.b`)}</p>
            <p className="fine">
              <Icon name="info" size={14} /> {t(`lg.${id}.p`)}
            </p>
            <label className="check">
              <input type="checkbox" checked={item?.done ?? false} disabled={readOnly} onChange={(e) => set(id, { done: e.target.checked })} />
              <span>{t('lg.done')}</span>
            </label>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">{t('lg.who')}</span>
                <input className="input" value={item?.who ?? ''} maxLength={120} disabled={readOnly} placeholder={t('lg.who.p')} onChange={(e) => set(id, { who: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{t('lg.where')}</span>
                <input className="input" value={item?.where ?? ''} maxLength={300} disabled={readOnly} placeholder={t('lg.where.p')} onChange={(e) => set(id, { where: e.target.value })} />
              </label>
            </div>
          </section>
        );
      })}
      <p className="fine">
        <Icon name="info" size={14} /> {t('lg.note')}
      </p>
    </div>
  );
}
