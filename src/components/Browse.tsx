import { ButtonItem, PanelSection, PanelSectionRow, TextField } from "@decky/ui";
import { useEffect, useState } from "react";
import { GameBrief, GameSystem, Result, Summary, getConsoles, searchGames } from "../api";
import { pickGame, setNav, useNav } from "../nav";
import { mediaUrl } from "../util";
import { ErrorBox, InlinePicker, ListRow, Loading, MUTED, Note, ShowMore, clamp } from "./ui";

interface Props {
  recent: GameBrief[];
  /** Start with the recent games list expanded (used when nothing is playing). */
  autoOpen: boolean;
  /** System to preselect in the search, usually the console of the game being viewed. */
  defaultConsole?: string;
  onPick: (g: GameBrief) => void;
}

const PAGE = 20;
let systemsCache: GameSystem[] | null = null;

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

function SearchSection({ defaultConsole, onPick }: { defaultConsole?: string; onPick: (g: GameBrief) => void }) {
  const { searchConsole } = useNav();
  const [systems, setSystems] = useState<GameSystem[] | null>(systemsCache);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GameBrief[] | null>(null);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let alive = true;
    getConsoles()
      .then((r) => {
        if (!alive) return;
        if (r.ok) {
          systemsCache = r.consoles;
          setSystems(r.consoles);
        }
        else setLoadError(r.error);
      })
      .catch((e) => alive && setLoadError(`Something went wrong: ${String(e)}`));
    return () => {
      alive = false;
    };
  }, []);

  const preferred = systems?.find((c) => c.name.toLowerCase() === (defaultConsole ?? "").toLowerCase());
  const consoleId = searchConsole ?? preferred?.id ?? systems?.[0]?.id ?? null;

  useEffect(() => {
    const q = query.trim();
    if (!consoleId || q.length < 2) {
      setResults(null);
      setSearching(false);
      setError(null);
      return;
    }
    let alive = true;
    setSearching(true);
    setError(null);
    const timer = window.setTimeout(async () => {
      try {
        const r = await searchGames(consoleId, q, 100);
        if (!alive) return;
        if (r.ok) {
          setResults(r.games);
          setTotal(r.total);
          setLimit(PAGE);
        } else {
          setError(r.error);
        }
      } catch (e) {
        if (alive) setError(`Something went wrong: ${String(e)}`);
      }
      if (alive) setSearching(false);
    }, 450);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [consoleId, query]);

  if (loadError) return <ErrorBox error={loadError} />;
  if (!systems) return <Loading label="Loading systems…" />;

  return (
    <>
      <InlinePicker
        title="System"
        options={systems.map((c) => ({ data: c.id, label: c.name }))}
        value={consoleId}
        onChange={(id) => setNav({ searchConsole: id })}
      />
      <PanelSectionRow>
        <TextField label="Game Name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </PanelSectionRow>
      <Note>Searches one system at a time. The first search on a system downloads its game list, which can take a moment.</Note>
      {searching && <Loading label="Searching…" />}
      {error && <ErrorBox error={error} />}
      {!searching && !error && results && results.length === 0 && <Note>No games with achievements matched that name.</Note>}
      {!searching && results && results.length > 0 && (
        <>
          <Note>
            Showing {Math.min(limit, results.length)} of {total} matches
          </Note>
          {results.slice(0, limit).map((g) => (
            <GameRow key={g.id} g={g} onPick={onPick} />
          ))}
          {results.length > limit && <ShowMore onClick={() => setLimit((l) => l + PAGE)} />}
        </>
      )}
    </>
  );
}

export function BrowsePanel({ recent, autoOpen, defaultConsole, onPick }: Props) {
  const [openRecent, setOpenRecent] = useState(autoOpen);
  const [openSearch, setOpenSearch] = useState(false);

  return (
    <PanelSection title="Browse">
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => setOpenRecent((v) => !v)}>
          {openRecent ? "Hide Recent Games" : "Recent Games"}
        </ButtonItem>
      </PanelSectionRow>
      {openRecent && recent.length === 0 && <Note>No recently played games were found.</Note>}
      {openRecent &&
        recent.map((g) => (
          <GameRow
            key={g.id}
            g={g}
            onPick={(game) => {
              setOpenRecent(false);
              onPick(game);
            }}
          />
        ))}

      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => setOpenSearch((v) => !v)}>
          {openSearch ? "Hide Search" : "Search Games"}
        </ButtonItem>
      </PanelSectionRow>
      {openSearch && (
        <SearchSection
          defaultConsole={defaultConsole}
          onPick={(game) => {
            setOpenSearch(false);
            onPick(game);
          }}
        />
      )}
    </PanelSection>
  );
}

/** The Browse tab: pick another game to view, from recent games or by searching. */
export function BrowseTab({ summary }: { summary: { loading: boolean; res: Result<Summary> | null; refresh: () => void } }) {
  const { override } = useNav();
  const { loading, res, refresh } = summary;

  if (loading && !res) return <PanelSection title="Browse"><Loading /></PanelSection>;
  if (!res || !res.ok) {
    return (
      <PanelSection title="Browse">
        <ErrorBox error={res ? res.error : "No response."} onRetry={refresh} />
      </PanelSection>
    );
  }
  const defaultConsole = override?.console ?? res.game?.console ?? res.recent[0]?.console;
  return (
    <BrowsePanel
      recent={res.recent}
      autoOpen
      defaultConsole={defaultConsole}
      onPick={(g) => {
        pickGame(g);
        setNav({ tab: "game" });
      }}
    />
  );
}
