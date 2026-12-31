import { ButtonItem, PanelSection, PanelSectionRow, Toggle } from "@decky/ui";
import { useMemo, useState } from "react";
import { Filter, SortKey, pickSort, setNav, useNav } from "../nav";
import { Achievement, GameData, getGame } from "../api";
import { badgeUrl, formatDate, openExternal, SITE } from "../util";
import { BackButton, Chip, ErrorBox, InlinePicker, ListRow, Loading, MUTED, Note, ShowMore, Stat, clamp, useResult } from "./ui";
import { CommentsSection } from "./Comments";

const FILTERS: { data: Filter; label: string }[] = [
  { data: "all", label: "All" },
  { data: "missable", label: "Missable" },
  { data: "progression", label: "Progression" },
  { data: "win_condition", label: "Win Condition" },
  { data: "uncategorized", label: "Uncategorized" },
];

const SORTS: { data: SortKey; label: string }[] = [
  { data: "listed", label: "Listed Order" },
  { data: "recent", label: "Recently Unlocked" },
  { data: "missable_first", label: "Missable First" },
  { data: "points_desc", label: "Points (High to Low)" },
  { data: "points_asc", label: "Points (Low to High)" },
  { data: "rarity", label: "Rarity (Rarest First)" },
  { data: "title", label: "Title (A to Z)" },
];

const PAGE = 40;

const TYPE_LABEL: Record<string, string> = {
  missable: "Missable",
  progression: "Progression",
  win_condition: "Win Condition",
};
const TYPE_COLOR: Record<string, string> = {
  missable: "rgba(255,160,0,0.55)",
  progression: "rgba(26,159,255,0.45)",
  win_condition: "rgba(255,215,0,0.45)",
};

function matchesFilter(a: Achievement, f: Filter): boolean {
  switch (f) {
    case "all":
      return true;
    case "missable":
      return a.missable;
    case "progression":
      return a.type === "progression";
    case "win_condition":
      return a.type === "win_condition";
    case "uncategorized":
      return !a.missable && !a.type;
  }
}

function sortList(list: Achievement[], key: SortKey): Achievement[] {
  const byOrder = (a: Achievement, b: Achievement) => a.order - b.order || a.id - b.id;
  const out = [...list];
  switch (key) {
    case "listed":
      return out.sort(byOrder);
    case "missable_first":
      return out.sort((a, b) => Number(b.missable) - Number(a.missable) || byOrder(a, b));
    case "points_desc":
      return out.sort((a, b) => b.points - a.points || byOrder(a, b));
    case "points_asc":
      return out.sort((a, b) => a.points - b.points || byOrder(a, b));
    case "rarity":
      return out.sort((a, b) => a.rarity - b.rarity || byOrder(a, b));
    case "title":
      return out.sort((a, b) => a.title.localeCompare(b.title));
    case "recent":
      return out.sort(
        (a, b) => (Date.parse(b.dateEarned ?? "") || 0) - (Date.parse(a.dateEarned ?? "") || 0) || byOrder(a, b)
      );
  }
}

function TypeChips({ a }: { a: Achievement }) {
  const types: string[] = [];
  if (a.missable) types.push("missable");
  if (a.type && a.type !== "missable") types.push(a.type);
  return (
    <>
      {types.map((t) => (
        <Chip key={t} color={TYPE_COLOR[t]}>
          {TYPE_LABEL[t]}
        </Chip>
      ))}
    </>
  );
}

function AchievementRow({ a, onOpen }: { a: Achievement; onOpen: (a: Achievement) => void }) {
  return (
    <ListRow focusId={`a-${a.id}`} onActivate={() => onOpen(a)} dim={a.unlocked}>
      <img
        src={badgeUrl(a.badge, !a.unlocked)}
        width={40}
        height={40}
        style={{ borderRadius: 4, flexShrink: 0 }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.2, ...clamp(2) }}>{a.title}</div>
        <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.25, ...clamp(2) }}>{a.description}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", marginTop: 3, fontSize: 11 }}>
          <span>{a.points} points</span>
          <span style={{ color: MUTED }}>· {a.rarity.toFixed(1)}% of players</span>
          <TypeChips a={a} />
        </div>
      </div>
    </ListRow>
  );
}

export function AchievementDetail({ gameId, a: opened, onBack }: { gameId: number; a: Achievement; onBack: () => void }) {
  // `opened` is a snapshot from when the row was picked, so look up its current state.
  const { res } = useResult(() => getGame(gameId), [gameId], `game:${gameId}`, true);
  const a = (res && res.ok ? res.achievements.find((x) => x.id === opened.id) : undefined) ?? opened;
  return (
    <>
      <PanelSection>
        <BackButton label="Back to List" onBack={onBack} />
      </PanelSection>
      <PanelSection title="Achievement">
        <PanelSectionRow>
          <div style={{ display: "flex", gap: 12, width: "100%" }}>
            <img src={badgeUrl(a.badge, !a.unlocked)} width={64} height={64} style={{ borderRadius: 6, flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.2, wordBreak: "break-word" }}>{a.title}</div>
              <div style={{ fontSize: 12, color: MUTED, marginTop: 3, lineHeight: 1.3, wordBreak: "break-word" }}>
                {a.description}
              </div>
            </div>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ width: "100%" }}>
            <Stat label="Points" value={a.points} />
            <Stat label="RetroPoints" value={a.truePoints} />
            <Stat label="Unlocked by" value={`${a.rarity.toFixed(1)}% of players`} />
            <Stat
              label="Status"
              value={a.unlocked ? `${a.hardcore ? "Hardcore" : "Softcore"} · ${formatDate(a.dateEarned)}` : "Locked"}
            />
          </div>
        </PanelSectionRow>
        {(a.missable || a.type) && (
          <PanelSectionRow>
            <div style={{ display: "flex", gap: 4 }}>
              <TypeChips a={a} />
            </div>
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => openExternal(`${SITE}/achievement/${a.id}`)}>
            View on RetroAchievements
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
      <CommentsSection kind="achievement" id={a.id} />
    </>
  );
}

export function AchievementsPanel({ gameId, onOpen }: { gameId: number; onOpen: (a: Achievement) => void }) {
  const { loading, res, reload } = useResult(() => getGame(gameId), [gameId], `game:${gameId}`, true);
  const { filter, sort, showUnlocked } = useNav();
  const [limit, setLimit] = useState(PAGE);

  const game: GameData | null = res && res.ok ? res : null;

  const list = useMemo(() => {
    if (!game) return [];
    const filtered = game.achievements.filter((a) => (showUnlocked || !a.unlocked) && matchesFilter(a, filter));
    return sortList(filtered, sort);
  }, [game, filter, sort, showUnlocked]);

  if (loading) return <Loading label="Loading achievements…" />;
  if (!res || !res.ok) return <ErrorBox error={res ? res.error : "No response."} onRetry={reload} />;
  if (!game) return null;

  const pct = game.totalCount ? Math.round((game.unlockedCount * 100) / game.totalCount) : 0;

  return (
    <PanelSection title="Achievements">
      {game.totalCount === 0 ? (
        <Note>This game doesn't have any achievements yet.</Note>
      ) : (
        <>
          <PanelSectionRow>
            <div style={{ width: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                <span>
                  {game.unlockedCount} of {game.totalCount} unlocked
                </span>
                <span style={{ color: MUTED }}>
                  {game.pointsEarned} of {game.pointsTotal} points
                </span>
              </div>
              <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.15)", overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", background: "#1a9fff" }} />
              </div>
            </div>
          </PanelSectionRow>

          <InlinePicker
            title="Filter"
            topGap={12}
            options={FILTERS}
            value={filter}
            onChange={(v) => {
              setNav({ filter: v });
              setLimit(PAGE);
            }}
            trailing={
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                <div style={{ fontSize: 11, color: MUTED }}>Unlocked</div>
                <Toggle
                  value={showUnlocked}
                  onChange={(v) => {
                    // Flipping the switch yourself makes it your setting, so changing sort leaves it alone.
                    setNav({ showUnlocked: v, autoUnlocked: false });
                    setLimit(PAGE);
                  }}
                />
              </div>
            }
          />
          <InlinePicker
            title="Sort"
            topGap={12}
            options={SORTS}
            value={sort}
            onChange={(v) => {
              pickSort(v);
              setLimit(PAGE);
            }}
          />

          {!game.typed && (
            <Note>Achievement types couldn't be loaded, so only achievements with [m] in their title show as missable.</Note>
          )}
          <Note topGap={12}>
            Showing {Math.min(limit, list.length)} of {list.length} achievements
          </Note>

          {list.length === 0 && (
            <Note>
              {filter === "all" && !showUnlocked
                ? "Nothing left to unlock here. Turn on Unlocked to see what you've earned."
                : "No achievements match this filter."}
            </Note>
          )}
          {list.slice(0, limit).map((a) => (
            <PanelSectionRow key={a.id}>
              <AchievementRow a={a} onOpen={onOpen} />
            </PanelSectionRow>
          ))}
          {list.length > limit && <ShowMore onClick={() => setLimit((l) => l + PAGE)} />}
        </>
      )}
    </PanelSection>
  );
}
