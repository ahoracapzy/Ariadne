import { useEffect, useState } from 'react';
import type { Vault } from '../../shared/schema';
import { useT } from '../i18n';
import { Icon, Logo } from '../icons';
import { CardsUnlockDialog } from '../components/FamilyKeys';
import { Button, ConfirmDialog, PassphraseInput, useToast } from '../ui';

export function Unlock({ retryAfterMs, onUnlocked, onErased }: { retryAfterMs: number; onUnlocked: (v: Vault, encrypted: boolean) => void; onErased: () => void }) {
  const t = useT();
  const toast = useToast();
  const [pass, setPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(Math.ceil(retryAfterMs / 1000));
  const [busy, setBusy] = useState(false);
  const [erase, setErase] = useState(false);
  const [cards, setCards] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const submit = async () => {
    if (!pass || busy || wait > 0) return;
    setBusy(true);
    const r = await window.ariadne.vault.unlock(pass);
    if (!r.ok) {
      setBusy(false);
      setError(t('c.wrongPass'));
      setWait(Math.ceil((r.data?.retryAfterMs ?? 0) / 1000));
      return;
    }
    const loaded = await window.ariadne.vault.load();
    setBusy(false);
    if (!loaded.ok || !loaded.data) return setError(t('err.open'));
    onUnlocked(loaded.data, true);
  };

  return (
    <main className="lock-screen">
      <div className="lock-card" data-annot="unlock-card">
        <Logo size={40} />
        <h1 className="display-sm">{t('k.title')}</h1>
        <p className="muted">{t('k.lead')}</p>
        <PassphraseInput label={t('c.passphrase')} value={pass} onChange={(v) => { setPass(v); setError(null); }} autoFocus onEnter={() => void submit()} />
        {error && (
          <p className="field-error" role="alert">
            <Icon name="alert" size={16} /> {error}
            {wait > 0 && ` ${t('k.wait', { s: wait })}`}
          </p>
        )}
        <Button variant="primary" disabled={!pass || busy || wait > 0} onClick={() => void submit()} icon="lock">
          {t('k.unlock')}
        </Button>
        <button type="button" className="link-btn" onClick={() => setCards(true)} data-annot="use-cards">
          {t('k.useCards')}
        </button>
        <button type="button" className="link-btn" onClick={() => setErase(true)}>
          {t('k.forgot')}
        </button>
      </div>
      {cards && (
        <CardsUnlockDialog
          onClose={() => setCards(false)}
          onUnlocked={async () => {
            const loaded = await window.ariadne.vault.load();
            if (!loaded.ok || !loaded.data) return;
            onUnlocked(loaded.data, true);
          }}
        />
      )}
      {erase && (
        <ConfirmDialog
          title={t('k.eraseTitle')}
          danger
          requireText="ERASE"
          confirmLabel={t('c.erase')}
          onClose={() => setErase(false)}
          onConfirm={async () => {
            await window.ariadne.vault.wipe();
            toast(t('k.erased'));
            onErased();
          }}
          body={<p>{t('k.eraseBody')}</p>}
        />
      )}
    </main>
  );
}
