import { ButtonItem, PanelSection, PanelSectionRow } from "@decky/ui";
import { useState } from "react";
import { Result, Summary, getAwards, clearCache } from "../api";
import { fmt, formatDate, mediaUrl, openExternal, SITE } from "../util";
import { ErrorBox, ListRow, Loading, MUTED, Note, ShowMore, Stat, clamp, clearResultCache, useResult } from "./ui";

const PAGE = 15;

interface Props {
  summary: { loading: boolean; res: Result<Summary> | null; refresh: () => void };
  version: string;
  onLogout: () => void;
}

function AwardsSection() {
  const { loading, res, reload } = useResult(() => getAwards(), [], "awards", true);
  const [limit, setLimit] = useState(PAGE);

  if (loading) return <PanelSection title="Awards"><Loading label="Loading awards…" /></PanelSection>;
  if (!res || !res.ok) {
    return (
      <PanelSection title="Awards">
        <ErrorBox error={res ? res.error : "No response."} onRetry={reload} />
      </PanelSection>
    );
  }
  const c = res.counts;
  return (
    <>
      <PanelSection title="Awards">
        <PanelSectionRow>
          <div style={{ width: "100%" }}>
            <Stat label="Total" value={fmt(c.total)} />
            <Stat label="Mastery" value={fmt(c.mastery)} />
            <Stat label="Completion" value={fmt(c.completion)} />
            <Stat label="Beaten (Hardcore)" value={fmt(c.beatenHardcore)} />
            <Stat label="Beaten (Softcore)" value={fmt(c.beatenSoftcore)} />
            <Stat label="Events" value={fmt(c.event)} />
            <Stat label="Site Awards" value={fmt(c.site)} />
          </div>
        </PanelSectionRow>
      </PanelSection>
      <PanelSection title="Recent Awards">
        {res.awards.length === 0 && <Note>No awards to show yet.</Note>}
        {res.awards.slice(0, limit).map((a, i) => (
          <PanelSectionRow key={`${a.title}-${a.date}-${i}`}>
            <ListRow focusId={`w-${i}`} onActivate={a.gameId ? () => openExternal(`${SITE}/game/${a.gameId}`) : undefined}>
              {a.icon && <img src={mediaUrl(a.icon)} width={40} height={40} style={{ borderRadius: 4, flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.2, ...clamp(2) }}>{a.title}</div>
                <div style={{ fontSize: 11, color: MUTED }}>
                  {a.label}
                  {a.console ? ` · ${a.console}` : ""}
                </div>
                <div style={{ fontSize: 11, color: MUTED }}>{formatDate(a.date)}</div>
              </div>
            </ListRow>
          </PanelSectionRow>
        ))}
        {res.awards.length > limit && <ShowMore onClick={() => setLimit((l) => l + PAGE)} />}
      </PanelSection>
    </>
  );
}

export function ProfileTab({ summary, version, onLogout }: Props) {
  const { loading, res, refresh } = summary;
  const p = res && res.ok ? res.profile : null;
  const [epoch, setEpoch] = useState(0);

  return (
    <>
      <PanelSection title="Profile">
        {loading && !res && <Loading label="Loading profile…" />}
        {res && !res.ok && <ErrorBox error={res.error} onRetry={refresh} />}
        {p && (
          <>
            <PanelSectionRow>
              <div style={{ display: "flex", gap: 12, alignItems: "center", width: "100%" }}>
                {p.pic && <img src={mediaUrl(p.pic)} width={56} height={56} style={{ borderRadius: 6, flexShrink: 0 }} />}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, wordBreak: "break-word" }}>{p.user}</div>
                  {p.motto && <div style={{ fontSize: 11, color: MUTED, marginTop: 2, wordBreak: "break-word" }}>{p.motto}</div>}
                </div>
              </div>
            </PanelSectionRow>
            <PanelSectionRow>
              <div style={{ width: "100%" }}>
                <Stat label="Member Since" value={formatDate(p.memberSince)} />
                <Stat
                  label="Rank"
                  value={p.rank ? `#${fmt(p.rank)}${p.totalRanked ? ` of ${fmt(p.totalRanked)}` : ""}` : "Unranked"}
                />
              </div>
            </PanelSectionRow>
          </>
        )}
      </PanelSection>

      {p && (
        <PanelSection title="Points">
          <PanelSectionRow>
            <div style={{ width: "100%" }}>
              <Stat label="Hardcore" value={fmt(p.points)} />
              <Stat label="Softcore" value={fmt(p.softcorePoints)} />
              <Stat label="RetroPoints" value={fmt(p.truePoints)} />
            </div>
          </PanelSectionRow>
        </PanelSection>
      )}

      <AwardsSection key={epoch} />

      <PanelSection title="Account">
        {p && (
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={() => openExternal(`${SITE}/user/${encodeURIComponent(p.user)}`)}>
              View Profile on RetroAchievements
            </ButtonItem>
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={async () => {
              await clearCache();
              clearResultCache();
              refresh();
              setEpoch((n) => n + 1);
            }}
          >
            Refresh All Data
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={onLogout}>
            Log Out
          </ButtonItem>
        </PanelSectionRow>
        <Note>CheevoViewer v{version}</Note>
      </PanelSection>
    </>
  );
}
