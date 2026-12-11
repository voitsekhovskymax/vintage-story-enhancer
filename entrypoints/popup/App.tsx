import { useEffect, type ReactNode } from 'react';
import {
  ArrowUp, BarChart3, Bell, BookOpen, ExternalLink, Eye, EyeOff, Gamepad2, House, Keyboard, Languages, Link, ListChecks,
  LifeBuoy, Mail, MessageSquare, Moon, Package, PanelTop, RefreshCw, Rows3, Search, ShieldCheck, Sparkles, Sun, SunMoon, UserRound, X,
  type LucideIcon,
} from 'lucide-react';
import { i18n } from '#i18n';
import { browser } from 'wxt/browser';
import { track } from '../../shared/analytics';
import { setStatistics } from '../../shared/consent';
import { compareVersions } from '../../shared/gameversion';
import {
  analyticsAskedItem, analyticsEnabledItem, gameUpdateItem, hiddenItem, latestStableItem, notifyCountsItem, SITE_URLS, updateSettings, wikiLanguageItem,
  type Features, type Settings, type Site, type ThemeMode,
} from '../../shared/settings';
import { useItem, useSettings } from './hooks';
import { GithubMark, ISSUES_URL, REPO_URL } from '../../shared/repo';

const THEMES: { value: ThemeMode; icon: LucideIcon; label: string }[] = [
  { value: 'auto', icon: SunMoon, label: i18n.t('theme.autoShort') },
  { value: 'light', icon: Sun, label: i18n.t('theme.lightShort') },
  { value: 'dark', icon: Moon, label: i18n.t('theme.darkShort') },
];

const SITES: { key: Site; icon: LucideIcon; label: string }[] = [
  { key: 'www', icon: House, label: i18n.t('popup.siteWww') },
  { key: 'mods', icon: Package, label: i18n.t('popup.siteMods') },
  { key: 'wiki', icon: BookOpen, label: i18n.t('popup.siteWiki') },
  { key: 'account', icon: UserRound, label: i18n.t('popup.siteAccount') },
];

type Feat = { key: keyof Features; icon: LucideIcon; label: string };
const FEATURE_GROUPS: { title: string; items: Feat[] }[] = [
  { title: i18n.t('popup.features'), items: [
    { key: 'quickSearch', icon: Search, label: i18n.t('popup.featQuickSearch') },
    { key: 'shortcuts', icon: Keyboard, label: i18n.t('popup.featShortcuts') },
    { key: 'backToTop', icon: ArrowUp, label: i18n.t('popup.featBackToTop') },
    { key: 'navIcons', icon: PanelTop, label: i18n.t('popup.featNavIcons') },
    { key: 'gameUpdates', icon: Sparkles, label: i18n.t('popup.featGameUpdates') },
    { key: 'notifyBadge', icon: Bell, label: i18n.t('popup.featNotifyBadge') },
  ] },
  { title: i18n.t('popup.siteMods'), items: [
    { key: 'gameVersion', icon: Gamepad2, label: i18n.t('popup.featGameVersion') },
    { key: 'followedUpdates', icon: RefreshCw, label: i18n.t('popup.featFollowedUpdates') },
    { key: 'modLists', icon: ListChecks, label: i18n.t('popup.featModLists') },
    { key: 'hideMods', icon: EyeOff, label: i18n.t('popup.featHideMods') },
  ] },
  { title: i18n.t('popup.siteWiki'), items: [
    { key: 'wikiPreviews', icon: Eye, label: i18n.t('popup.featWikiPreviews') },
    { key: 'headingLinks', icon: Link, label: i18n.t('popup.featHeadingLinks') },
    { key: 'stickyTables', icon: Rows3, label: i18n.t('popup.featStickyTables') },
    { key: 'wikiLanguage', icon: Languages, label: i18n.t('popup.featWikiLanguage') },
  ] },
];

const VERSION_HISTORY = 'https://wiki.vintagestory.at/Special:MyLanguage/Version_history';
const NOTIFY_LINKS = {
  forum: 'https://www.vintagestory.at/notifications/',
  messages: 'https://www.vintagestory.at/messenger/',
  mods: 'https://mods.vintagestory.at/notifications',
} as const;

const openTab = (url: string) => { void browser.tabs.create({ url }); };
const langName = (code: string) => {
  try { return new Intl.DisplayNames([browser.i18n.getUILanguage()], { type: 'language' }).of(code) ?? code; } catch { return code; }
};

export default function App() {
  const settings = useSettings();
  const latestStable = useItem(latestStableItem);
  const game = useItem(gameUpdateItem);
  const counts = useItem(notifyCountsItem);
  const hidden = useItem(hiddenItem);
  const wikiLang = useItem(wikiLanguageItem);
  const stats = useItem(analyticsEnabledItem);
  const asked = useItem(analyticsAskedItem);

  useEffect(() => { track('popup_opened'); }, []);

  if (!settings) return null;
  const theme = settings.theme;

  const save = (fn: (s: Settings) => Settings, setting: string, value: string) => {
    track('setting_changed', { setting, value });
    void updateSettings(fn);
  };

  const gameNew = settings.features.gameUpdates && game && compareVersions(game.latest, game.seen) > 0 ? game.latest : null;
  const markGameSeen = () => { if (game) void gameUpdateItem.setValue({ ...game, seen: game.latest }); };

  const n = {
    forum: counts?.www?.notify ?? 0,
    messages: counts?.www?.inbox ?? 0,
    mods: counts?.mods?.notify ?? 0,
  };
  const unread = settings.features.notifyBadge && n.forum + n.messages + n.mods > 0;

  const hiddenCount = (hidden?.mods.length ?? 0) + (hidden?.authors.length ?? 0);

  return (
    <main className="popup">
      <div className="head">
        <img src="/icon/48.png" alt="" width={32} height={32} />
        <div>
          <h1>{i18n.t('popup.title')}</h1>
          <p>{i18n.t('popup.subtitle')}</p>
        </div>
      </div>

      {asked === false && (
        <section className="notice">
          <BarChart3 size={18} className="notice-icon" />
          <div className="notice-body">
            <strong>{i18n.t('privacy.askTitle')}</strong>
            <span className="notice-text">{i18n.t('popup.statsSub')}</span>
            <div className="notice-actions">
              <button type="button" className="btn-primary" onClick={() => void setStatistics(true, 'popup')}>{i18n.t('privacy.allow')}</button>
              <button type="button" className="btn-ghost" onClick={() => void setStatistics(false, 'popup')}>{i18n.t('privacy.deny')}</button>
              <button type="button" className="link" onClick={() => openTab(browser.runtime.getURL('/privacy.html'))}>{i18n.t('popup.statsDetails')}</button>
            </div>
          </div>
        </section>
      )}

      {gameNew && (
        <section className="notice">
          <Sparkles size={18} className="notice-icon" />
          <div className="notice-body">
            <strong>{i18n.t('popup.gameUpdateTitle', [gameNew])}</strong>
            <div className="notice-actions">
              <button type="button" className="btn-primary" onClick={() => {
                track('game_update_opened');
                markGameSeen();
                openTab(VERSION_HISTORY);
              }}>{i18n.t('popup.gameUpdateOpen')}</button>
              <button type="button" className="btn-ghost" onClick={markGameSeen}>{i18n.t('popup.gameUpdateDismiss')}</button>
            </div>
          </div>
        </section>
      )}

      {unread && (
        <Section title={i18n.t('popup.notifications')}>
          {([
            ['forum', Bell, i18n.t('popup.notifyForum')],
            ['messages', Mail, i18n.t('popup.notifyInbox')],
            ['mods', MessageSquare, i18n.t('popup.notifyMods')],
          ] as const).filter(([k]) => n[k] > 0).map(([k, Icon, label]) => (
            <button key={k} type="button" className="row row-link" onClick={() => {
              track('notifications_opened', { target: k });
              openTab(NOTIFY_LINKS[k]);
            }}>
              <span className="row-icon"><Icon size={16} /></span>
              <span className="row-label">{label}</span>
              <span className="count">{n[k] > 99 ? '99+' : n[k]}</span>
              <ExternalLink size={14} className="row-go" />
            </button>
          ))}
          <p className="hint">{i18n.t('popup.notifyHint')}</p>
        </Section>
      )}

      <Section title={i18n.t('popup.appearance')}>
        <div className="segmented" role="radiogroup" aria-label={i18n.t('theme.toggle')}>
          {THEMES.map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              role="radio"
              aria-checked={theme === value}
              className={theme === value ? 'active' : ''}
              onClick={() => save((s) => ({ ...s, theme: value }), 'theme', value)}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title={i18n.t('popup.sites')}>
        {SITES.map(({ key, icon: Icon, label }) => (
          <Row key={key} icon={<Icon size={16} />} label={label}
            extra={
              <a className="open" href={SITE_URLS[key]} target="_blank" rel="noreferrer"
                title={i18n.t('popup.open')} onClick={(e) => { e.preventDefault(); openTab(SITE_URLS[key]); }}>
                <ExternalLink size={14} />
              </a>
            }
          >
            <Switch checked={settings.sites[key]}
              onChange={(v) => save((s) => ({ ...s, sites: { ...s.sites, [key]: v } }), `site:${key}`, v ? 'on' : 'off')} />
          </Row>
        ))}
      </Section>

      {FEATURE_GROUPS.map((group, gi) => (
      <Section key={group.title} title={group.title}>
        {group.items.map(({ key, icon: Icon, label }) => {
          let sub: ReactNode;
          if (key === 'gameVersion' && latestStable) sub = i18n.t('popup.latestStable', [latestStable.version]);
          if (key === 'wikiLanguage' && wikiLang?.lang) {
            const name = langName(wikiLang.lang);
            sub = (
              <>
                {i18n.t(wikiLang.auto ? 'popup.wikiLangAuto' : 'popup.wikiLangSet', [name])}{' '}
                <button type="button" className="link" onClick={(e) => {
                  e.preventDefault();
                  void wikiLanguageItem.setValue({ lang: null, auto: false, dismissed: [] });
                }}>{i18n.t('popup.wikiLangReset')}</button>
              </>
            );
          }
          return (
            <Row key={key} icon={<Icon size={16} />} label={label} sub={sub}>
              <Switch checked={settings.features[key]}
                onChange={(v) => save((s) => ({ ...s, features: { ...s.features, [key]: v } }), `feature:${key}`, v ? 'on' : 'off')} />
            </Row>
          );
        })}
        {gi === FEATURE_GROUPS.length - 1 && <p className="hint">{i18n.t('popup.reloadHint')}</p>}
      </Section>
      ))}

      {hidden && hiddenCount > 0 && (
        <Section title={`${i18n.t('popup.hidden')} · ${hiddenCount}`}>
          <ul className="hidden-list">
            {hidden.authors.map((a) => (
              <li key={`a:${a.hash}`}>
                <UserRound size={14} className="row-icon" />
                <span className="hidden-name">{i18n.t('popup.hiddenAuthor', [a.name])}</span>
                <button type="button" className="icon-btn" title={i18n.t('popup.hiddenRemove')} aria-label={i18n.t('popup.hiddenRemove')}
                  onClick={() => {
                    track('mod_hidden', { kind: 'author', action: 'unhide' });
                    void hiddenItem.setValue({ ...hidden, authors: hidden.authors.filter((x) => x.hash !== a.hash) });
                  }}><X size={14} /></button>
              </li>
            ))}
            {hidden.mods.map((m) => (
              <li key={`m:${m.url}`}>
                <Package size={14} className="row-icon" />
                <a className="hidden-name" href={`https://mods.vintagestory.at${m.url}`}
                  onClick={(e) => { e.preventDefault(); openTab(`https://mods.vintagestory.at${m.url}`); }}>{m.name || m.url}</a>
                <button type="button" className="icon-btn" title={i18n.t('popup.hiddenRemove')} aria-label={i18n.t('popup.hiddenRemove')}
                  onClick={() => {
                    track('mod_hidden', { kind: 'mod', action: 'unhide' });
                    void hiddenItem.setValue({ ...hidden, mods: hidden.mods.filter((x) => x.url !== m.url) });
                  }}><X size={14} /></button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={i18n.t('popup.privacy')}>
        <Row icon={<BarChart3 size={16} />} label={i18n.t('popup.statsLabel')} sub={i18n.t('popup.statsSub')}>
          <Switch checked={!!stats} onChange={(v) => void setStatistics(v, 'popup')} />
        </Row>
        <button type="button" className="row row-link" onClick={() => openTab(browser.runtime.getURL('/privacy.html'))}>
          <span className="row-icon"><ShieldCheck size={16} /></span>
          <span className="row-label">{i18n.t('popup.privacy')}</span>
          <ExternalLink size={14} className="row-go" />
        </button>
      </Section>

      <div className="foot">
        <span>{i18n.t('popup.version', [browser.runtime.getManifest().version])}</span>
        <span aria-hidden="true">·</span>
        <a className="foot-link" href={REPO_URL} onClick={(e) => { e.preventDefault(); openTab(REPO_URL); }}>
          <GithubMark size={13} /> GitHub
        </a>
        <span aria-hidden="true">·</span>
        <a className="foot-link" href={ISSUES_URL} onClick={(e) => { e.preventDefault(); openTab(ISSUES_URL); }}>
          <LifeBuoy size={13} /> {i18n.t('popup.support')}
        </a>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Row({ icon, label, sub, extra, children }: {
  icon: ReactNode; label: string; sub?: ReactNode; extra?: ReactNode; children: ReactNode;
}) {
  return (
    <label className="row">
      <span className="row-icon">{icon}</span>
      <span className="row-label">{label}{sub && <span className="row-sub">{sub}</span>}</span>
      {extra}
      {children}
    </label>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <input type="checkbox" role="switch" className="switch" checked={checked}
      onChange={(e) => onChange(e.target.checked)} />
  );
}
