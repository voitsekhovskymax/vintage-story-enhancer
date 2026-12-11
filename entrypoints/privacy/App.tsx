import { useEffect, useState } from 'react';
import { BarChart3, Check, ShieldCheck, X } from 'lucide-react';
import { i18n } from '#i18n';
import { browser } from 'wxt/browser';
import { ALWAYS_SENT, ANALYTICS_EVENTS, AREAS, NEVER_SENT } from '../../shared/analytics-events';
import { setStatistics, statsHost } from '../../shared/consent';
import { analyticsAskedItem, analyticsEnabledItem } from '../../shared/settings';
import { useItem, useSettings } from '../popup/hooks';
import { GithubMark, REPO_URL } from '../../shared/repo';

// Locale keys are typed literals; the catalogue builds them from event names.
type Key = Parameters<typeof i18n.t>[0];
const t = (key: string, subs?: string[]) => (i18n.t as (k: Key, s?: string[]) => string)(key as Key, subs);

const SENT_LABELS = ['privacy.sentVersion', 'privacy.sentBrowser', 'privacy.sentOs', 'privacy.sentLanguage', 'privacy.sentUrl'];

export default function App() {
  useSettings(); // theme
  const enabled = useItem(analyticsEnabledItem);
  const asked = useItem(analyticsAskedItem);
  const [justAnswered, setJustAnswered] = useState(false);
  const welcome = new URLSearchParams(location.search).has('welcome');
  const host = statsHost();

  useEffect(() => {
    document.title = `${t('privacy.title')} · Vintage Story Enhancer`;
    document.documentElement.lang = browser.i18n.getUILanguage();
    document.documentElement.dir = t('@@bidi_dir');
  }, []);

  if (enabled === null || asked === null) return null;

  const answer = async (on: boolean, from: 'welcome' | 'privacy') => {
    await setStatistics(on, from);
    setJustAnswered(true);
  };

  return (
    <main className="page">
      <header className="page-head">
        <img src="/icon/48.png" alt="" width={40} height={40} />
        <div>
          <h1>{t('privacy.title')}</h1>
          <p>
            Vintage Story Enhancer {browser.runtime.getManifest().version} ·{' '}
            <a className="repo-link" href={REPO_URL} target="_blank" rel="noopener noreferrer"><GithubMark size={13} /> GitHub</a>
          </p>
        </div>
      </header>

      {welcome && (
        <section className="card card-welcome">
          <h2><Check size={18} /> {t('privacy.welcomeTitle')}</h2>
          <p>{t('privacy.welcomeBody')}</p>
        </section>
      )}

      {!asked ? (
        <section className="card card-ask">
          <h2><BarChart3 size={18} /> {t('privacy.askTitle')}</h2>
          <p>{t('privacy.askBody')}</p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => void answer(true, welcome ? 'welcome' : 'privacy')}>{t('privacy.allow')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => void answer(false, welcome ? 'welcome' : 'privacy')}>{t('privacy.deny')}</button>
          </div>
        </section>
      ) : (
        <section className="card">
          {justAnswered && <p className="note">{t('privacy.answered')}</p>}
          <label className="row">
            <span className="row-icon"><BarChart3 size={16} /></span>
            <span className="row-label">{t('privacy.toggle')}
              <span className="row-sub">{t(enabled ? 'privacy.statusOn' : 'privacy.statusOff')}</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={enabled}
              onChange={(e) => void setStatistics(e.target.checked, 'privacy')} />
          </label>
        </section>
      )}
      {!host && <p className="note">{t('privacy.notConfigured')}</p>}

      <section className="card">
        <h2><ShieldCheck size={18} /> {t('privacy.howTitle')}</h2>
        <ul className="list">
          <li>{t('privacy.how1', [host ?? 'umami.is'])}</li>
          <li>{t('privacy.how2')}</li>
          <li>{t('privacy.how3')}</li>
          <li>{t('privacy.how4')}</li>
        </ul>
      </section>

      <div className="grid">
        <section className="card">
          <h2><X size={18} /> {t('privacy.neverTitle')}</h2>
          <ul className="list list-never">{NEVER_SENT.map((k) => <li key={k}>{t(k)}</li>)}</ul>
        </section>
        <section className="card">
          <h2>{t('privacy.alwaysTitle')}</h2>
          <dl className="sent">
            {ALWAYS_SENT.map((p, i) => (
              <div key={p.name}>
                <dt>{t(SENT_LABELS[i]!)}</dt>
                <dd><code>{p.name}</code> <span className="muted">{p.values}</span></dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="card">
        <h2>{t('privacy.eventsTitle')}</h2>
        <p className="muted">{t('privacy.eventsIntro')}</p>
        {Object.entries(AREAS).map(([area, key]) => (
          <div key={area} className="area">
            <h3>{t(key)}</h3>
            <table className="events">
              <thead>
                <tr><th>{t('privacy.colEvent')}</th><th>{t('privacy.colWhen')}</th><th>{t('privacy.colData')}</th></tr>
              </thead>
              <tbody>
                {ANALYTICS_EVENTS.filter((e) => e.area === area).map((e) => (
                  <tr key={e.name}>
                    <td><code>{e.name}</code></td>
                    <td>{t(`ev.${e.name}`)}</td>
                    <td>
                      {'props' in e && e.props
                        ? e.props.map((p) => <div key={p.name}><code>{p.name}</code> <span className="muted">{p.values}</span></div>)
                        : <span className="muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </main>
  );
}
