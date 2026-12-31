import { Focusable, PanelSection, PanelSectionRow, staticClasses, useQuickAccessVisible } from "@decky/ui";
import { definePlugin } from "@decky/api";
import { useCallback, useEffect, useState } from "react";
import { FaTrophy } from "react-icons/fa";
import { Result, Settings, Summary, getSettings, getSummary, logout } from "./api";
import { Tab, canGoBack, goBack, resetNav, setNav, useNav } from "./nav";
import { useViewMemory } from "./scroll";
import { BrowseTab } from "./components/Browse";
import { GameTab } from "./components/GameTab";
import { LoginForm } from "./components/Login";
import { ProfileTab } from "./components/ProfileTab";
import { Loading, SegButton, clearResultCache } from "./components/ui";

const VERSION = "1.0.1";
const POLL_MS = 30000;

// Decky lays the title out in a flex row, so a bare title div is only as wide as its text. Growing
// it to fill the row makes the header span the whole panel. The header is also lifted above the
// scrolling content (along with the wrapper Decky puts it in, which would otherwise trap its
// z-index) so buttons and focus-scaled rows scroll behind it. The rule is rendered inside the
// title view because that mounts in the QAM's document, which a stylesheet added from plugin
// code would never reach. `:has(> .cheevoviewer-title)` matches only the title's direct parent.
const TITLE_STYLES = `
:has(> .cheevoviewer-title) { position: relative; z-index: 10; }
`;

// Kept for the session so reopening the panel renders the same page immediately.
let cachedSettings: Settings | null = null;
let cachedSummary: Result<Summary> | null = null;

/** Loads the user summary, refreshing it when the QAM is opened and periodically while it stays open. */
function useSummary(enabled: boolean) {
  const [state, setState] = useState<{ loading: boolean; res: Result<Summary> | null }>(
    cachedSummary ? { loading: false, res: cachedSummary } : { loading: true, res: null }
  );

  const visible = useQuickAccessVisible();

  const load = useCallback(async (force: boolean, silent: boolean) => {
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try {
      const res = await getSummary(force);
      if (res.ok) cachedSummary = res;
      // A failed quiet refresh keeps the data already on screen.
      setState({ loading: false, res: !res.ok && silent && cachedSummary ? cachedSummary : res });
    } catch (e) {
      const err: Result<Summary> = { ok: false, error: `Something went wrong: ${String(e)}` };
      setState({ loading: false, res: silent && cachedSummary ? cachedSummary : err });
    }
  }, []);

  useEffect(() => {
    if (!enabled || !visible) return;
    // With a cached summary the page is already drawn, so refresh quietly instead of flagging it as loading.
    load(true, cachedSummary !== null);
    const timer = window.setInterval(() => load(false, true), POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, visible, load]);

  return { ...state, refresh: () => load(true, false) };
}

function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <PanelSection>
      <PanelSectionRow>
        <Focusable style={{ display: "flex", gap: 8, width: "100%" }} flow-children="horizontal">
          <SegButton label="Game" active={tab === "game"} onClick={() => onChange("game")} />
          <SegButton label="Browse" active={tab === "browse"} onClick={() => onChange("browse")} />
          <SegButton label="Profile" active={tab === "profile"} onClick={() => onChange("profile")} />
        </Focusable>
      </PanelSectionRow>
    </PanelSection>
  );
}

function Content() {
  const [settings, setSettingsState] = useState<Settings | null>(cachedSettings);
  const setSettings = (v: Settings | null) => {
    cachedSettings = v;
    setSettingsState(v);
  };
  const nav = useNav();
  const tab = nav.tab;

  useEffect(() => {
    getSettings()
      .then((v) => setSettings(v))
      .catch(() => setSettings({ username: "", hasKey: false }));
  }, []);

  const loggedIn = !!settings && settings.hasKey && !!settings.username;
  const summary = useSummary(loggedIn);
  const detailId = nav.detail ? (nav.detail.type === "achievement" ? nav.detail.ach.id : nav.detail.lb.id) : "";
  const viewKey = `${nav.tab}|${nav.override?.id ?? "current"}|${nav.section}|${nav.detail?.type ?? ""}${detailId}`;
  const marker = useViewMemory(viewKey, loggedIn);

  if (!settings) {
    return (
      <PanelSection>
        <Loading />
      </PanelSection>
    );
  }

  if (!loggedIn) {
    return (
      <LoginForm
        initialUsername={settings.username}
        onDone={(username) => {
          setSettings({ username, hasKey: true });
          setNav({ tab: "game" });
        }}
      />
    );
  }

  // B steps back one level (achievement or game view) instead of leaving the plugin.
  const handleBack = canGoBack(nav);

  return (
    <Focusable
      noFocusRing
      onCancel={
        handleBack
          ? (e) => {
              e?.stopPropagation?.();
              goBack();
            }
          : undefined
      }
    >
      <div ref={marker} style={{ height: 0 }} />
      <TabBar tab={tab} onChange={(t) => setNav({ tab: t })} />
      {tab === "game" ? (
        <GameTab username={settings.username} summary={summary} />
      ) : tab === "browse" ? (
        <BrowseTab summary={summary} />
      ) : (
        <ProfileTab
          summary={summary}
          version={VERSION}
          onLogout={async () => {
            await logout();
            resetNav();
            clearResultCache();
            cachedSummary = null;
            setSettings({ username: settings.username, hasKey: false });
          }}
        />
      )}
    </Focusable>
  );
}

export default definePlugin(() => {
  return {
    name: "CheevoViewer",
    titleView: (
      <>
        <style dangerouslySetInnerHTML={{ __html: TITLE_STYLES }} />
        <div
          className={`${staticClasses.Title} cheevoviewer-title`}
          style={{ flex: 1, width: "100%", minWidth: 0, boxSizing: "border-box", position: "relative", zIndex: 10 }}
        >
          CheevoViewer
        </div>
      </>
    ),
    content: <Content />,
    icon: <FaTrophy />,
    onDismount() {},
  };
});
