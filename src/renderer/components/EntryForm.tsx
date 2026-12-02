import { useId, useMemo, useState } from 'react';
import { detectSecrets, type SecretFinding } from '../../shared/secrets';
import { fieldHint, fieldLabel, fieldPlaceholder, optionLabel, suggestionText, type FieldDef, type SectionDef } from '../../shared/sections';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Button } from '../ui';

interface Props {
  def: SectionDef;
  initial?: Record<string, string>;
  /** Show only the short set of fields (guide mode). */
  compact?: boolean;
  submitLabel: string;
  onSubmit: (values: Record<string, string>) => void;
  onCancel?: () => void;
  disabled?: boolean;
}

function SecretNote({ finding, onClear, onKeep }: { finding: SecretFinding; onClear: () => void; onKeep: () => void }) {
  const t = useT();
  return (
    <div className="secret-note" role="status" data-annot="secret-warning">
      <Icon name="alert" size={18} />
      <div>
        <strong>{t(`sx.${finding.kind === 'recovery-phrase' ? 'recovery' : finding.kind === 'private-key' ? 'key' : finding.kind === 'card-number' ? 'card' : 'password'}.t`)}</strong>
        <p>{t(`sx.${finding.kind === 'recovery-phrase' ? 'recovery' : finding.kind === 'private-key' ? 'key' : finding.kind === 'card-number' ? 'card' : 'password'}.m`)}</p>
        <div className="row-gap">
          <Button small onClick={onClear}>
            {t('x.clear')}
          </Button>
          <Button small variant="ghost" onClick={onKeep}>
            {t('x.keep')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function EntryForm({ def, initial, compact, submitLabel, onSubmit, onCancel, disabled }: Props) {
  const t = useT();
  const uid = useId();
  const fields = useMemo<FieldDef[]>(() => (compact ? def.fields.filter((f) => f.quick) : def.fields), [compact, def]);
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...(initial ?? {}) }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [kept, setKept] = useState<Set<string>>(new Set());

  const findings = useMemo(() => {
    const out: Record<string, SecretFinding | undefined> = {};
    for (const f of fields) {
      if (f.type === 'select') continue;
      out[f.key] = detectSecrets(values[f.key] ?? '')[0];
    }
    return out;
  }, [fields, values]);

  const set = (key: string, v: string) => {
    setValues((x) => ({ ...x, [key]: v }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const submit = () => {
    const errs: Record<string, string> = {};
    for (const f of fields) if (f.required && !(values[f.key] ?? '').trim()) errs[f.key] = t('c.err.required');
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) if (v.trim()) clean[k] = v.trim();
    onSubmit(clean);
    if (compact) {
      setValues({});
      setKept(new Set());
    }
  };

  return (
    <form
      className="entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {fields.map((f) => {
        const id = `${uid}-${f.key}`;
        const finding = findings[f.key];
        const showNote = finding && !kept.has(f.key);
        const placeholder = fieldPlaceholder(t, def.id, f.key);
        const hint = fieldHint(t, def.id, f.key);
        return (
          <div className="field" key={f.key}>
            <label className="field-label" htmlFor={id}>
              {fieldLabel(t, def.id, f.key)}
              {f.required && <span className="req"> {t('c.required')}</span>}
            </label>
            {f.type === 'select' ? (
              <select id={id} className="input" value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} disabled={disabled}>
                <option value="">{t('c.choose')}</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {optionLabel(t, o)}
                  </option>
                ))}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea id={id} className="input textarea" rows={compact ? 3 : 4} value={values[f.key] ?? ''} placeholder={placeholder} onChange={(e) => set(f.key, e.target.value)} maxLength={4000} disabled={disabled} />
            ) : (
              <>
                <input
                  id={id}
                  className={`input${errors[f.key] ? ' input-error' : ''}`}
                  type={f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : f.type === 'date' ? 'date' : 'text'}
                  value={values[f.key] ?? ''}
                  placeholder={placeholder}
                  onChange={(e) => set(f.key, e.target.value)}
                  maxLength={300}
                  list={f.suggestions ? `${id}-list` : undefined}
                  disabled={disabled}
                  aria-invalid={errors[f.key] ? true : undefined}
                  autoComplete="off"
                  dir={f.type === 'tel' || f.type === 'email' || f.type === 'date' ? 'ltr' : undefined}
                />
                {f.suggestions && (
                  <datalist id={`${id}-list`}>
                    {f.suggestions.map((s) => (
                      <option key={s} value={suggestionText(t, s)} />
                    ))}
                  </datalist>
                )}
              </>
            )}
            {hint && !errors[f.key] && <span className="field-hint">{hint}</span>}
            {errors[f.key] && <span className="field-error">{errors[f.key]}</span>}
            {showNote && finding && <SecretNote finding={finding} onClear={() => set(f.key, '')} onKeep={() => setKept((k) => new Set(k).add(f.key))} />}
          </div>
        );
      })}
      <div className="form-actions">
        {onCancel && <Button onClick={onCancel}>{t('c.cancel')}</Button>}
        <Button variant="primary" type="submit" disabled={disabled}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
