import { ButtonItem, PanelSection, PanelSectionRow } from "@decky/ui";
import { useCallback, useEffect, useState } from "react";
import { Leaderboard, LeaderboardEntry, getLeaderboardEntries, getLeaderboards } from "../api";
import { openExternal, SITE, timeAgo } from "../util";
import { BackButton, ErrorBox, ListRow, Loading, MUTED, Note, ShowMore, Stat, clamp, useResult } from "./ui";

const PAGE = 25;
const entryCache = new Map<number, { entries: LeaderboardEntry[]; total: number }>();

export function LeaderboardsPanel({ gameId, onOpen }: { gameId: number; onOpen: (lb: Leaderboard) => void }) {
  const { loading, res, reload } = useResult(() => getLeaderboards(gameId), [gameId], `lbs:${gameId}`);

  if (loading) return <Loading label="Loading leaderboards…" />;
  if (!res || !res.ok) return <ErrorBox error={res ? res.error : "No response."} onRetry={reload} />;

  return (
    <PanelSection title="Leaderboards">
      {res.leaderboards.length === 0 && <Note>This game doesn't have any leaderboards.</Note>}
      {res.leaderboards.map((lb) => (
        <PanelSectionRow key={lb.id}>
          <ListRow focusId={`lb-${lb.id}`} onActivate={() => onOpen(lb)}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.2, ...clamp(2) }}>{lb.title}</div>
              {lb.description && (
                <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.25, ...clamp(2) }}>{lb.description}</div>
              )}
              {lb.topUser && (
                <div style={{ fontSize: 11, marginTop: 2 }}>
                  <span style={{ color: MUTED }}>Top:</span> {lb.topUser} · {lb.topScore}
                </div>
              )}
            </div>
          </ListRow>
        </PanelSectionRow>
      ))}
    </PanelSection>
  );
}

export function LeaderboardDetail({
  lb,
  username,
  onBack,
}: {
  lb: Leaderboard;
  username: string;
  onBack: () => void;
}) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() => entryCache.get(lb.id)?.entries ?? []);
  const [total, setTotal] = useState(() => entryCache.get(lb.id)?.total ?? 0);
  const [loading, setLoading] = useState(!entryCache.has(lb.id));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const r = await getLeaderboardEntries(lb.id, PAGE, offset);
        if (!r.ok) setError(r.error);
        else {
          setTotal(r.total);
          setEntries((prev) => (offset === 0 ? r.entries : [...prev, ...r.entries]));
          if (offset === 0) entryCache.set(lb.id, { entries: r.entries, total: r.total });
        }
      } catch (e) {
        setError(`Something went wrong: ${String(e)}`);
      }
      setLoading(false);
    },
    [lb.id]
  );

  useEffect(() => {
    const cached = entryCache.get(lb.id);
    setEntries(cached?.entries ?? []);
    setTotal(cached?.total ?? 0);
    load(0);
  }, [load, lb.id]);

  return (
    <>
      <PanelSection>
        <BackButton label="Back to Leaderboards" onBack={onBack} />
      </PanelSection>
      <PanelSection title="Leaderboard">
        <PanelSectionRow>
          <div style={{ width: "100%" }}>
            <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.2, wordBreak: "break-word" }}>{lb.title}</div>
            {lb.description && (
              <div style={{ fontSize: 12, color: MUTED, marginTop: 3, lineHeight: 1.3, wordBreak: "break-word" }}>
                {lb.description}
              </div>
            )}
            <div style={{ marginTop: 6 }}>
              <Stat label="Ranked by" value={lb.lowerIsBetter ? "Lowest first" : "Highest first"} />
            </div>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => openExternal(`${SITE}/leaderboardinfo.php?i=${lb.id}`)}>
            View on RetroAchievements
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Rankings">
        {error && <ErrorBox error={error} onRetry={() => load(0)} />}
        {!error && loading && entries.length === 0 && <Loading label="Loading rankings…" />}
        {!error && !loading && entries.length === 0 && <Note>Nobody has set a score yet.</Note>}
        {entries.map((e) => {
          const mine = e.user.toLowerCase() === username.toLowerCase();
          return (
            <PanelSectionRow key={`${e.rank}-${e.user}`}>
              <ListRow focusId={`e-${e.rank}-${e.user}`} highlight={mine}>
                <div style={{ width: 34, textAlign: "right", fontWeight: 700, fontSize: 13, flexShrink: 0 }}>#{e.rank}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: mine ? 700 : 500, wordBreak: "break-word" }}>{e.user}</div>
                  {e.date && <div style={{ fontSize: 11, color: MUTED }}>{timeAgo(e.date)}</div>}
                </div>
                <div style={{ fontWeight: 600, fontSize: 13, flexShrink: 0 }}>{e.score}</div>
              </ListRow>
            </PanelSectionRow>
          );
        })}
        {!error && entries.length > 0 && entries.length < total &&
          (loading ? <Loading label="Loading more…" /> : <ShowMore label="Show More Rankings" onClick={() => load(entries.length)} />)}
      </PanelSection>
    </>
  );
}
