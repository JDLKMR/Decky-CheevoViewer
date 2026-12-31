import { ButtonItem, DialogButton, Focusable, PanelSection, PanelSectionRow } from "@decky/ui";
import { useEffect } from "react";
import { FaSyncAlt } from "react-icons/fa";
import { GameBrief, Result, Summary } from "../api";
import { Section, pickGame, setNav, useNav } from "../nav";
import { mediaUrl, openExternal, SITE } from "../util";
import { AchievementDetail, AchievementsPanel } from "./Achievements";
import { CommentsSection } from "./Comments";
import { LeaderboardDetail, LeaderboardsPanel } from "./Leaderboards";
import { SubsetsPanel } from "./Subsets";
import { ErrorBox, Loading, MUTED, Note, SegButton, clamp } from "./ui";

const SECTIONS: { data: Section; label: string }[] = [
  { data: "achievements", label: "Achievements" },
  { data: "leaderboards", label: "Leaderboards" },
  { data: "comments", label: "Comments" },
  { data: "subsets", label: "Subsets" },
];

interface Props {
  username: string;
  summary: { loading: boolean; res: Result<Summary> | null; refresh: () => void };
}

function CurrentGameCard({ summary }: { summary: Props["summary"] }) {
  const { loading, res, refresh } = summary;
  return (
    <PanelSection title="Currently Playing">
      {loading && !res && <Loading />}
      {res && !res.ok && <ErrorBox error={res.error} onRetry={refresh} />}
      {res && res.ok && (
        <PanelSectionRow>
          <div style={{ display: "flex", gap: 10, alignItems: "center", width: "100%" }}>
            {res.playing && res.game ? (
              <>
                {res.game.icon && (
                  <img src={mediaUrl(res.game.icon)} width={48} height={48} style={{ borderRadius: 6, flexShrink: 0 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.2, ...clamp(2) }}>{res.game.title}</div>
                  <div style={{ fontSize: 11, color: MUTED }}>{res.game.console}</div>
                  {res.presence && (
                    <div style={{ fontSize: 11, color: MUTED, marginTop: 2, ...clamp(2) }}>{res.presence}</div>
                  )}
                </div>
              </>
            ) : (
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Nothing is being played</div>
                <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>
                  RetroAchievements doesn't see an active game for this profile.
                </div>
              </div>
            )}
            <DialogButton
              onClick={refresh}
              style={{ minWidth: 0, width: 36, height: 36, padding: 0, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
            >
              <FaSyncAlt size={13} />
            </DialogButton>
          </div>
        </PanelSectionRow>
      )}
    </PanelSection>
  );
}

function GameView({
  game,
  username,
  onPickGame,
}: {
  game: GameBrief;
  username: string;
  onPickGame: (g: GameBrief) => void;
}) {
  const { section, detail, viewGameId } = useNav();

  // When the playing game changes, start the new game on its achievements list.
  useEffect(() => {
    if (viewGameId !== game.id) setNav({ viewGameId: game.id, section: "achievements", detail: null });
  }, [game.id, viewGameId]);

  if (detail?.type === "achievement") {
    return <AchievementDetail gameId={game.id} a={detail.ach} onBack={() => setNav({ detail: null })} />;
  }
  if (detail?.type === "leaderboard") {
    return <LeaderboardDetail lb={detail.lb} username={username} onBack={() => setNav({ detail: null })} />;
  }

  return (
    <>
      <PanelSection title="View">
        <PanelSectionRow>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
            {[SECTIONS.slice(0, 2), SECTIONS.slice(2)].map((row, i) => (
              <Focusable key={i} style={{ display: "flex", gap: 8 }} flow-children="horizontal">
                {row.map((o) => (
                  <SegButton
                    key={o.data}
                    label={o.label}
                    active={section === o.data}
                    onClick={() => setNav({ section: o.data, detail: null })}
                  />
                ))}
              </Focusable>
            ))}
          </div>
        </PanelSectionRow>
      </PanelSection>

      {section === "achievements" && (
        <AchievementsPanel gameId={game.id} onOpen={(ach) => setNav({ detail: { type: "achievement", ach } })} />
      )}
      {section === "leaderboards" && (
        <LeaderboardsPanel gameId={game.id} onOpen={(lb) => setNav({ detail: { type: "leaderboard", lb } })} />
      )}
      {section === "comments" && (
        <>
          <CommentsSection kind="game" id={game.id} />
          <PanelSection>
            <PanelSectionRow>
              <ButtonItem layout="below" onClick={() => openExternal(`${SITE}/game/${game.id}`)}>
                View on RetroAchievements
              </ButtonItem>
            </PanelSectionRow>
          </PanelSection>
        </>
      )}
      {section === "subsets" && <SubsetsPanel gameId={game.id} onPick={onPickGame} />}
    </>
  );
}

export function GameTab({ username, summary }: Props) {
  const { override } = useNav();
  const res = summary.res;
  const current: GameBrief | null = res && res.ok && res.playing ? res.game : null;
  const viewGame = override ?? current;

  return (
    <>
      <CurrentGameCard summary={summary} />

      {override && (
        <PanelSection title="Viewing">
          <PanelSectionRow>
            <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, wordBreak: "break-word" }}>{override.title}</div>
          </PanelSectionRow>
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={() => pickGame(null)}>
              {current ? "Back to Current Game" : "Close Game"}
            </ButtonItem>
          </PanelSectionRow>
        </PanelSection>
      )}

      {viewGame ? (
        <GameView game={viewGame} username={username} onPickGame={pickGame} />
      ) : (
        res &&
        res.ok && (
          <PanelSection>
            <Note>Nothing to show yet. Open the Browse tab to pick a game to look at.</Note>
          </PanelSection>
        )
      )}
    </>
  );
}
