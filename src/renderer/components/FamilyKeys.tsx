import { useState } from 'react';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Button, Dialog, PassphraseInput, useToast } from '../ui';

/** Asks for the passphrase and the card counts, then saves printable key cards as a PDF. The codes never reach the screen. */
export function FamilyKeysDialog({ onClose, onMade }: { onClose: () => void; onMade: (needed: number, total: number) => void }) {
  const t = useT();
  const toast = useToast();
  const [pass, setPass] = useState('');
  const [total, setTotal] = useState(5);
  const [needed, setNeeded] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const make = async () => {
    if (!pass || busy) return;
    setBusy(true);
    setError(null);
    const r = await window.ariadne.vault.makeFamilyKeys({ passphrase: pass, needed, total });
    setBusy(false);
    if (r.ok) {
      onMade(needed, total);
      toast(t('fk.done'));
      return onClose();
    }
    if (r.error === 'cancelled') return;
    setError(r.error === 'wrong' ? t('c.wrongPass') : t('fk.err'));
  };

  return (
    <Dialog
      title={t('fk.dlgTitle')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          <Button variant="primary" icon="export" disabled={!pass || busy} onClick={() => void make()}>
            {t('fk.make')}
          </Button>
        </>
      }
    >
      <p className="muted">{t('fk.dlgIntro')}</p>
      <PassphraseInput label={t('c.passphrase')} value={pass} onChange={(v) => { setPass(v); setError(null); }} autoFocus onEnter={() => void make()} />
      <div className="form-grid">
        <label className="field">
          <span className="field-label">{t('fk.total')}</span>
          <select className="input" value={total} onChange={(e) => { const n = Number(e.target.value); setTotal(n); if (needed > n) setNeeded(n); }}>
            {[2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t('fk.needed')}</span>
          <select className="input" value={needed} onChange={(e) => setNeeded(Number(e.target.value))}>
            {[2, 3, 4, 5, 6, 7].filter((n) => n <= total).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <p className="fine">
        <Icon name="info" size={14} /> {t('fk.hint')}
      </p>
      {error && (
        <p className="field-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </p>
      )}
    </Dialog>
  );
}

/** Lets a family member unlock the guide by typing the codes from their key cards. */
export function CardsUnlockDialog({ onClose, onUnlocked }: { onClose: () => void; onUnlocked: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const lines = text.split(/[\n;,]+/).map((l) => l.trim()).filter(Boolean);
    if (busy) return;
    if (lines.length === 0) return setError(t('kc.e.none'));
    setBusy(true);
    const r = await window.ariadne.vault.unlockWithCards(lines);
    setBusy(false);
    if (r.ok) return onUnlocked();
    const code = r.error;
    if (code === 'typo') setError(t('kc.e.typo'));
    else if (code === 'mixed') setError(t('kc.e.mixed'));
    else if (code === 'few') setError(r.data?.needed ? t('kc.e.few', { k: r.data.needed, n: r.data.have ?? 0 }) : t('kc.e.none'));
    else setError(t('kc.e.wrong'));
  };

  return (
    <Dialog
      wide
      title={t('k.cardsTitle')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          <Button variant="primary" icon="lock" disabled={busy || !text.trim()} onClick={() => void submit()}>
            {t('k.cardsBtn')}
          </Button>
        </>
      }
    >
      <p className="muted">{t('k.cardsBody')}</p>
      <textarea className="textarea code-input" dir="ltr" rows={6} spellCheck={false} autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setError(null); }} aria-label={t('k.cardsTitle')} />
      {error && (
        <p className="field-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </p>
      )}
    </Dialog>
  );
}
