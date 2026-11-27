import { PanelSection, PanelSectionRow } from "@decky/ui";
import { useCallback, useEffect, useState } from "react";
import { Comment, CommentKind, getComments } from "../api";
import { timeAgo } from "../util";
import { ErrorBox, FocusBlock, Loading, MUTED, Note, ShowMore } from "./ui";
import { CommentText, LinkButton, parseComment } from "./LinkText";

const PAGE = 20;
const firstPage = new Map<string, { comments: Comment[]; total: number }>();

function CommentItem({ c, focusId }: { c: Comment; focusId: string }) {
  const { parts, urls } = parseComment(c.text);
  return (
    <div style={{ width: "100%" }}>
      <FocusBlock focusId={focusId}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 2 }}>
          <span style={{ fontWeight: 600, fontSize: 12 }}>{c.user}</span>
          <span style={{ fontSize: 11, color: MUTED }}>{timeAgo(c.date)}</span>
        </div>
        <CommentText parts={parts} />
      </FocusBlock>
      {urls.map((u) => (
        <LinkButton key={u} url={u} />
      ))}
    </div>
  );
}

export function CommentsSection({ kind, id, title = "Comments" }: { kind: CommentKind; id: number; title?: string }) {
  const cacheKey = `${kind}:${id}`;
  const [comments, setComments] = useState<Comment[]>(() => firstPage.get(cacheKey)?.comments ?? []);
  const [total, setTotal] = useState(() => firstPage.get(cacheKey)?.total ?? 0);
  const [loading, setLoading] = useState(!firstPage.has(cacheKey));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const r = await getComments(kind, id, PAGE, offset);
        if (!r.ok) {
          setError(r.error);
        } else {
          setTotal(r.total);
          setComments((prev) => (offset === 0 ? r.comments : [...prev, ...r.comments]));
          if (offset === 0) firstPage.set(cacheKey, { comments: r.comments, total: r.total });
        }
      } catch (e) {
        setError(`Something went wrong: ${String(e)}`);
      }
      setLoading(false);
    },
    [kind, id, cacheKey]
  );

  useEffect(() => {
    const cached = firstPage.get(cacheKey);
    setComments(cached?.comments ?? []);
    setTotal(cached?.total ?? 0);
    load(0);
  }, [load, cacheKey]);

  return (
    <PanelSection title={title}>
      {error && <ErrorBox error={error} onRetry={() => load(0)} />}
      {!error && loading && comments.length === 0 && <Loading label="Loading comments…" />}
      {!error && !loading && comments.length === 0 && <Note>No comments yet.</Note>}
      {comments.map((c, i) => (
        <PanelSectionRow key={`${c.user}-${c.date}-${i}`}>
          <CommentItem c={c} focusId={`c-${kind}-${id}-${i}`} />
        </PanelSectionRow>
      ))}
      {!error && comments.length > 0 && comments.length < total && (
        loading ? <Loading label="Loading more…" /> : <ShowMore label="Show More Comments" onClick={() => load(comments.length)} />
      )}
    </PanelSection>
  );
}
