import { useState } from 'react';
import { DATE_FIELDS, dueText, daysUntil, isValidDate } from '../../shared/dates';
import { isEntryComplete } from '../../shared/score';
import { entrySubtitle, entryTitle, optionLabel, SECTIONS, sortedEntries } from '../../shared/sections';
import { newId, type Entry, type SectionId } from '../../shared/schema';
import { EntryForm } from '../components/EntryForm';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useVault } from '../store';
import { Badge, Button, ConfirmDialog, Dialog, IconButton, PageHeader, useToast } from '../ui';

type Editing = { mode: 'new' } | { mode: 'edit'; entry: Entry } | null;

export function SectionScreen({ id }: { id: SectionId }) {
  const t = useT();
  const def = SECTIONS[id];
  const { vault, edit, readOnly } = useVault();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const entries = sortedEntries(id, vault.sections[id]);
  const item = t(`s.${id}.i`);
  const addLabel = t('c.add', { item });

  const write = (fn: (list: Entry[]) => Entry[]) => edit((v) => ({ ...v, sections: { ...v.sections, [id]: fn(v.sections[id]) } }));
  const now = () => new Date().toISOString();

  return (
    <div className="page">
      <PageHeader
        icon={id}
        title={t(`s.${id}.t`)}
        summary={t(`s.${id}.m`)}
        actions={
          <Button variant="primary" icon="plus" disabled={readOnly} onClick={() => setEditing({ mode: 'new' })} data-annot="add-button">
            {addLabel}
          </Button>
        }
      />

      {entries.length === 0 ? (
        <div className="empty" data-annot="empty-state">
          <Icon name={id} size={34} />
          <h2>{t(`s.${id}.et`)}</h2>
          <p className="muted">{t(`s.${id}.eb`)}</p>
          <Button variant="primary" icon="plus" disabled={readOnly} onClick={() => setEditing({ mode: 'new' })}>
            {addLabel}
          </Button>
        </div>
      ) : (
        <ul className="entries" data-annot="entry-list">
          {entries.map((e) => {
            const complete = isEntryComplete(id, e);
            const sub = entrySubtitle(t, def, e);
            return (
              <li key={e.id} className="entry-row">
                <button type="button" className="entry-main" onClick={() => setEditing({ mode: 'edit', entry: e })} disabled={readOnly}>
                  <span className="entry-title">{entryTitle(t, def, e)}</span>
                  {sub && <span className="entry-sub">{sub}</span>}
                </button>
                <div className="entry-meta">
                  {id === 'contacts' && e.values.priority && <Badge tone={e.values.priority === 'Call first' ? 'brand' : 'neutral'}>{optionLabel(t, e.values.priority)}</Badge>}
                  {DATE_FIELDS.filter((d) => d.section === id).map((d) => {
                    const v = e.values[d.key];
                    if (!isValidDate(v)) return null;
                    const days = daysUntil(v);
                    return days <= 90 ? (
                      <Badge key={d.key} tone={days <= 30 ? 'warn' : 'neutral'}>
                        {dueText(t, days)}
                      </Badge>
                    ) : null;
                  })}
                  {!complete && <Badge tone="warn">{t('c.needsDetails')}</Badge>}
                </div>
                <div className="entry-actions">
                  <IconButton icon="edit" label={t('c.editEntry')} disabled={readOnly} onClick={() => setEditing({ mode: 'edit', entry: e })} />
                  <IconButton
                    icon="copy"
                    label={t('e.dup')}
                    disabled={readOnly}
                    onClick={() => {
                      write((l) => [...l, { id: newId(), updatedAt: now(), values: { ...e.values, [def.titleKey]: `${e.values[def.titleKey] ?? ''} (2)`.trim() } }]);
                      toast(t('e.dup'));
                    }}
                  />
                  <IconButton icon="trash" label={t('c.delete')} disabled={readOnly} onClick={() => setRemoving(e)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Dialog side title={editing.mode === 'new' ? addLabel : t('c.editEntry')} onClose={() => setEditing(null)}>
          <EntryForm
            def={def}
            initial={editing.mode === 'edit' ? editing.entry.values : undefined}
            submitLabel={editing.mode === 'new' ? addLabel : t('c.saveChanges')}
            onCancel={() => setEditing(null)}
            onSubmit={(values) => {
              if (editing.mode === 'new') write((l) => [...l, { id: newId(), values, updatedAt: now() }]);
              else write((l) => l.map((x) => (x.id === editing.entry.id ? { ...x, values, updatedAt: now() } : x)));
              setEditing(null);
            }}
          />
        </Dialog>
      )}

      {removing && (
        <ConfirmDialog
          title={t('e.delTitle')}
          danger
          confirmLabel={t('c.delete')}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            write((l) => l.filter((x) => x.id !== removing.id));
            setRemoving(null);
            toast(t('e.deleted'));
          }}
          body={<p>{t('e.delBody', { name: entryTitle(t, def, removing) })}</p>}
        />
      )}
    </div>
  );
}
