import { PanelSection, PanelSectionRow } from "@decky/ui";
import { GameBrief, getSubsets } from "../api";
import { mediaUrl } from "../util";
import { ErrorBox, ListRow, Loading, MUTED, Note, clamp, useResult } from "./ui";

function GameRow({ g, onPick }: { g: GameBrief; onPick: (g: GameBrief) => void }) {
  return (
    <PanelSectionRow>
      <ListRow focusId={`g-${g.id}`} onActivate={() => onPick(g)}>
        {g.icon && <img src={mediaUrl(g.icon)} width={40} height={40} style={{ borderRadius: 4, flexShrink: 0 }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.2, ...clamp(2) }}>{g.title}</div>
          <div style={{ fontSize: 11, color: MUTED }}>
            {g.console}
            {g.achievements ? ` · ${g.achievements} achievements` : ""}
          </div>
        </div>
      </ListRow>
    </PanelSectionRow>
  );
}

export function SubsetsPanel({ gameId, onPick }: { gameId: number; onPick: (g: GameBrief) => void }) {
  const { loading, res, reload } = useResult(() => getSubsets(gameId), [gameId], `subsets:${gameId}`);

  if (loading) return <Loading label="Finding subsets…" />;
  if (!res || !res.ok) return <ErrorBox error={res ? res.error : "No response."} onRetry={reload} />;

  const empty = !res.parent && res.subsets.length === 0;
  return (
    <>
      {res.parent && (
        <PanelSection title="Base Game">
          <GameRow g={res.parent} onPick={onPick} />
        </PanelSection>
      )}
      <PanelSection title="Subsets">
        {empty && <Note>This game doesn't have any subsets.</Note>}
        {!empty && res.subsets.length === 0 && <Note>No other subsets were found.</Note>}
        {res.subsets.map((g) => (
          <GameRow key={g.id} g={g} onPick={onPick} />
        ))}
        {!empty && <Note>Pick one to view its achievements, leaderboards, and comments.</Note>}
      </PanelSection>
    </>
  );
}
