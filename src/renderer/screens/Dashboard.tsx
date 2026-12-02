import { comingUp, dueText } from '../../shared/dates';
import { LEGACY_TOOLS } from '../../shared/legacy';
import { isEntryComplete, daysSince, evaluate, needsReview, type Check } from '../../shared/score';
import { SECTIONS, SECTION_LIST, entryTitle, fieldLabel } from '../../shared/sections';
import type { UpdateStatus } from '../../shared/update';
import { UpdateBox } from '../components/UpdateBox';
import { useT } from '../i18n';
import { Icon } from '../icons';
import type { Route } from '../routes';
import { useVault } from '../store';
import { Button } from '../ui';

interface Props {
  go: (r: Route) => void;
  update: UpdateStatus | null;
  updateDismissed: boolean;
  onDismissUpdate: () => void;
}

export function Dashboard({ go, update, updateDismissed, onDismissUpdate }: Props) {
  const t = useT();
  const { vault, edit, readOnly } = useVault();
  const { percent, checks } = evaluate(vault);
  const open = checks.filter((c) => !c.done);
  const firstOpen = open[0];
  const doneCount = checks.length - open.length;
  const review = needsReview(vault);
  const soon = comingUp(vault);
  const legacyOpen = !LEGACY_TOOLS.some((id) => vault.legacy?.[id]?.done);
  const since = daysSince(vault.reviewedAt);
  const headline = t(percent < 30 ? 'd.h0' : percent < 60 ? 'd.h1' : percent < 90 ? 'd.h2' : 'd.h3');

  const markReviewed = () => edit((v) => ({ ...v, reviewedAt: new Date().toISOString() }));
  const act = (c: Check) => {
    if (c.target === 'name') go({ name: 'settings' });
    else if (c.target === 'export') go({ name: 'export' });
    else if (c.target === 'review') markReviewed();
    else go({ name: 'section', id: c.target });
  };

  return (
    <div className="page">
      {update && update.level !== 'none' && update.showNotice && !updateDismissed && <UpdateBox status={update} onDismiss={onDismissUpdate} />}

      {review && (
        <section className="review-banner" data-annot="review-banner">
          <Icon name="calendar" size={22} />
          <div>
            <strong>{t('rv.title')}</strong>
            <p>
              {since === null ? t('rv.never') : t('rv.days', { n: since })} {t('rv.body')}
            </p>
          </div>
          <Button variant="primary" disabled={readOnly} onClick={markReviewed}>
            {t('rv.btn')}
          </Button>
        </section>
      )}

      <section className="hero" data-annot="readiness">
        <div className="hero-score" dir="ltr">
          <span className="hero-number">{percent}</span>
          <span className="hero-unit">%</span>
        </div>
        <div className="hero-body">
          <h1>{headline}</h1>
          <p className="muted">
            {t('d.done', { done: doneCount, total: checks.length })} {firstOpen ? <strong>{t('d.next', { label: t(`ck.${firstOpen.id}.l`) })}</strong> : t('d.all')}
          </p>
          <ol className="route" aria-label={t('d.progress')} data-annot="route">
            {checks.map((c, i) => (
              <li key={c.id} className={c.done ? 'done' : c.id === firstOpen?.id ? 'next' : ''} title={t(`ck.${c.id}.l`)}>
                <span className="dot">{c.done ? <Icon name="check" size={12} /> : i + 1}</span>
              </li>
            ))}
          </ol>
          <div className="row-gap">
            <Button variant="primary" icon="guide" onClick={() => go({ name: 'guide' })} disabled={readOnly}>
              {percent < 30 ? t('d.startGuide') : t('d.openGuide')}
            </Button>
            <Button icon="export" onClick={() => go({ name: 'export' })}>
              {t('d.print')}
            </Button>
          </div>
        </div>
      </section>

      <div className="two-col">
        <section className="panel" data-annot="next-steps">
          <h2>{t('d.left')}</h2>
          {open.length === 0 ? (
            <p className="muted">{t('d.nothingLeft')}</p>
          ) : (
            <ul className="todo">
              {open.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <div>
                    <strong>{t(`ck.${c.id}.l`)}</strong>
                    <small>{t(`ck.${c.id}.h`)}</small>
                  </div>
                  <Button small onClick={() => act(c)} disabled={readOnly && c.target !== 'export'}>
                    {c.target === 'review' ? t('d.confirm') : t('c.open')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel" data-annot="sections-list">
          <h2>{t('d.guide')}</h2>
          <ul className="toc-list">
            {SECTION_LIST.map((s) => {
              const total = vault.sections[s.id].length;
              const complete = vault.sections[s.id].filter((e) => isEntryComplete(s.id, e)).length;
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => go({ name: 'section', id: s.id })}>
                    <Icon name={s.id} size={20} />
                    <span className="toc-text">
                      <strong>{t(`s.${s.id}.t`)}</strong>
                      <small>{total === 0 ? t('d.none') : t('d.complete', { done: complete, total })}</small>
                    </span>
                    <Icon name="right" size={16} className="chev" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {legacyOpen && (
        <section className="panel" data-annot="legacy-nudge">
          <h2>{t('lg.nudgeT')}</h2>
          <p className="muted">{t('lg.nudgeB')}</p>
          <div className="row-gap">
            <Button icon="shield" onClick={() => go({ name: 'legacy' })}>
              {t('c.open')}
            </Button>
          </div>
        </section>
      )}

      {soon.length > 0 && (
        <section className="panel" data-annot="coming-up">
          <h2>{t('d.soon')}</h2>
          <ul className="todo">
            {soon.slice(0, 6).map((i) => (
              <li key={`${i.entry.id}-${i.key}`}>
                <div>
                  <strong>{entryTitle(t, SECTIONS[i.section], i.entry)}</strong>
                  <small>
                    {fieldLabel(t, i.section, i.key)} - {dueText(t, i.days)}
                  </small>
                </div>
                <Button small onClick={() => go({ name: 'section', id: i.section })}>
                  {t('c.open')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
