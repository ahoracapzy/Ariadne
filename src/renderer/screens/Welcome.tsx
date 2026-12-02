import { useState } from 'react';
import { applyTemplate, TEMPLATES } from '../../shared/sections';
import { emptyVault, type Vault } from '../../shared/schema';
import { LanguageSelect, useT } from '../i18n';
import { Icon, Logo } from '../icons';
import { MIN_PASSPHRASE } from '../limits';
import { Button, PassphraseInput, useToast } from '../ui';

type Step = 'intro' | 'you' | 'protect';

const PROMISES: Array<{ icon: 'guide' | 'shield' | 'check'; k: string }> = [
  { icon: 'guide', k: 'w.p1' },
  { icon: 'shield', k: 'w.p2' },
  { icon: 'check', k: 'w.p3' },
];

export function Welcome({ onDone }: { onDone: (vault: Vault, encrypted: boolean) => void }) {
  const t = useT();
  const toast = useToast();
  const [step, setStep] = useState<Step>('intro');
  const [name, setName] = useState('');
  const [template, setTemplate] = useState('single');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async (usePass: boolean) => {
    if (usePass) {
      if (pass.length < MIN_PASSPHRASE) return toast(t('c.err.len', { n: MIN_PASSPHRASE }), 'error');
      if (pass !== pass2) return toast(t('c.err.match'), 'error');
    }
    setBusy(true);
    const vault = applyTemplate(emptyVault(name.trim()), template, t);
    const r = await window.ariadne.vault.create(vault, usePass ? pass : null);
    setBusy(false);
    if (!r.ok) return toast(t('w.errCreate'), 'error');
    onDone(vault, usePass);
  };

  return (
    <main className="welcome">
      <div className="welcome-art" aria-hidden="true">
        <Logo size={44} />
        <p className="welcome-quote">{t('w.quote')}</p>
        <ol className="welcome-steps">
          {(['intro', 'you', 'protect'] as Step[]).map((s, i) => (
            <li key={s} className={s === step ? 'on' : ''}>
              <span>{i + 1}</span>
              {t(`w.s${i + 1}`)}
            </li>
          ))}
        </ol>
      </div>

      <div className="welcome-panel">
        <div className="welcome-lang">
          <LanguageSelect compact />
        </div>
        {step === 'intro' && (
          <div className="stack-lg" data-annot="welcome-intro">
            <div>
              <h1 className="display">{t('w.head')}</h1>
              <p className="lead-text">{t('w.lead')}</p>
            </div>
            <ul className="promises">
              {PROMISES.map((p) => (
                <li key={p.k}>
                  <Icon name={p.icon} size={22} />
                  <div>
                    <strong>{t(`${p.k}t`)}</strong>
                    <p>{t(`${p.k}b`)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div>
              <Button variant="primary" onClick={() => setStep('you')}>
                {t('w.start')}
              </Button>
              <p className="fine">{t('w.disclaimer')}</p>
            </div>
          </div>
        )}

        {step === 'you' && (
          <div className="stack-lg">
            <div>
              <h1 className="display-sm">{t('w.aboutTitle')}</h1>
              <p className="lead-text">{t('w.aboutLead')}</p>
            </div>
            <label className="field">
              <span className="field-label">{t('w.yourName')}</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('w.fullName')} autoFocus maxLength={120} data-annot="welcome-name" />
            </label>
            <fieldset className="choices" data-annot="welcome-templates">
              <legend className="field-label">{t('w.pick')}</legend>
              {TEMPLATES.map((tp) => (
                <label key={tp.id} className={`choice${template === tp.id ? ' on' : ''}`}>
                  <input type="radio" name="template" value={tp.id} checked={template === tp.id} onChange={() => setTemplate(tp.id)} />
                  <span>
                    <strong>{t(`tp.${tp.id}.t`)}</strong>
                    <small>{t(`tp.${tp.id}.s`)}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="row-gap">
              <Button onClick={() => setStep('intro')}>{t('c.back')}</Button>
              <Button variant="primary" onClick={() => setStep('protect')}>
                {t('c.continue')}
              </Button>
            </div>
          </div>
        )}

        {step === 'protect' && (
          <div className="stack-lg">
            <div>
              <h1 className="display-sm">{t('w.protTitle')}</h1>
              <p className="lead-text">{t('w.protLead')}</p>
            </div>
            <div className="stack" data-annot="welcome-passphrase">
              <PassphraseInput label={t('c.passphrase')} value={pass} onChange={setPass} describedBy="pass-hint" />
              <PassphraseInput label={t('w.repeat')} value={pass2} onChange={setPass2} onEnter={() => void create(true)} />
              <p id="pass-hint" className="field-hint">
                {t('w.hint', { n: MIN_PASSPHRASE })}
              </p>
            </div>
            <div className="row-gap">
              <Button onClick={() => setStep('you')}>{t('c.back')}</Button>
              <Button variant="primary" disabled={busy || pass.length < MIN_PASSPHRASE} onClick={() => void create(true)}>
                {t('w.create')}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => void create(false)}>
                {t('w.skip')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
