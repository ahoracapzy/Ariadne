import { useState } from 'react';
import { evaluate } from '../../shared/score';
import { entryTitle, SECTION_LIST } from '../../shared/sections';
import { newId } from '../../shared/schema';
import { EntryForm } from '../components/EntryForm';
import { useT } from '../i18n';
import { Icon } from '../icons';
import type { Route } from '../routes';
import { useVault } from '../store';
import { Button } from '../ui';

export function Guide({ go }: { go: (r: Route) => void }) {
  const t = useT();
  const { vault, edit, readOnly } = useVault();
  const [i, setI] = useState(0);
  const total = SECTION_LIST.length;
  const finished = i >= total;
  const def = SECTION_LIST[Math.min(i, total - 1)]!;
  const entries = vault.sections[def.id];
  const { percent } = evaluate(vault);
  const rtl = t.dir === 'rtl';

  return (
    <div className="page guide">
      <div className="guide-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(i, total)} aria-label={t('g.progress')} data-annot="guide-progress">
        {SECTION_LIST.map((s, n) => (
          <button key={s.id} type="button" className={`seg${n < i ? ' done' : n === i ? ' on' : ''}`} onClick={() => setI(n)} aria-label={`${n + 1}: ${t(`s.${s.id}.t`)}`} title={t(`s.${s.id}.t`)} />
        ))}
      </div>

      {!finished ? (
        <section className="guide-card">
          <p className="step-count">{t('g.step', { n: i + 1, total })}</p>
          <h1 className="display-sm" data-annot="guide-question">
            {t(`s.${def.id}.q`)}
          </h1>
          <p className="lead-text">{t(`s.${def.id}.x`)}</p>

          {entries.length > 0 && (
            <div className="added" data-annot="guide-added">
              <span className="muted">{t('g.added')}</span>
              <ul>
                {entries.map((e) => (
                  <li key={e.id}>
                    <Icon name="check" size={14} /> {entryTitle(t, def, e)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div data-annot="guide-form">
            <EntryForm
              key={`${def.id}-${entries.length}`}
              def={def}
              compact
              disabled={readOnly}
              submitLabel={t('c.add', { item: t(`s.${def.id}.i`) })}
              onSubmit={(values) => edit((v) => ({ ...v, sections: { ...v.sections, [def.id]: [...v.sections[def.id], { id: newId(), values, updatedAt: new Date().toISOString() }] } }))}
            />
          </div>

          <div className="guide-nav">
            <Button icon={rtl ? 'right' : 'left'} onClick={() => (i === 0 ? go({ name: 'overview' }) : setI(i - 1))}>
              {i === 0 ? t('g.leave') : t('c.back')}
            </Button>
            <Button variant={entries.length ? 'primary' : 'secondary'} onClick={() => setI(i + 1)}>
              {entries.length ? t('g.next') : t('g.skip')}
            </Button>
          </div>
        </section>
      ) : (
        <section className="guide-card guide-done">
          <p className="step-count">{t('g.doneStep')}</p>
          <h1 className="display-sm">{t('g.doneTitle', { p: percent })}</h1>
          <p className="lead-text">{t('g.doneLead')}</p>
          <div className="row-gap">
            <Button variant="primary" icon="export" onClick={() => go({ name: 'export' })}>
              {t('d.print')}
            </Button>
            <Button onClick={() => go({ name: 'overview' })}>{t('g.seeLeft')}</Button>
          </div>
        </section>
      )}
    </div>
  );
}
