import { useState } from 'react';
import { useT } from '../i18n';
import { MIN_PASSPHRASE } from '../limits';
import { Button, Dialog, PassphraseInput } from '../ui';

interface Props {
  title: string;
  intro: string;
  confirmLabel: string;
  /** Ask twice, for a new passphrase. */
  repeat?: boolean;
  onSubmit: (passphrase: string) => Promise<string | null>;
  onClose: () => void;
}

export function PassphraseDialog({ title, intro, confirmLabel, repeat, onSubmit, onClose }: Props) {
  const t = useT();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (repeat && a.length < MIN_PASSPHRASE) return setError(t('c.err.len', { n: MIN_PASSPHRASE }));
    if (repeat && a !== b) return setError(t('c.err.match'));
    setBusy(true);
    const err = await onSubmit(a);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          <Button variant="primary" disabled={busy || !a} onClick={() => void submit()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="stack">
        <p>{intro}</p>
        <PassphraseInput label={repeat ? t('st.newPass') : t('c.passphrase')} value={a} onChange={(v) => { setA(v); setError(null); }} autoFocus onEnter={repeat ? undefined : () => void submit()} />
        {repeat && <PassphraseInput label={t('w.repeat')} value={b} onChange={(v) => { setB(v); setError(null); }} onEnter={() => void submit()} />}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
