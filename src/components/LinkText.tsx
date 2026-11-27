import { Focusable } from "@decky/ui";
import { FaExternalLinkAlt } from "react-icons/fa";
import { ACCENT, ringStyle, useFocusRing } from "./ui";
import { decodeEntities, once, openExternal } from "../util";

const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"]+)/gi;
const TRAILING = /[.,;:!?)\]}'"]+$/;

export interface CommentPart {
  text: string;
  url?: string;
}

/** Splits comment text into plain and link parts, and collects the unique links. */
export function parseComment(text: string): { parts: CommentPart[]; urls: string[] } {
  const parts: CommentPart[] = [];
  const urls: string[] = [];
  decodeEntities(text)
    .split(URL_RE)
    .forEach((chunk, i) => {
      if (i % 2 === 0) {
        if (chunk) parts.push({ text: chunk });
        return;
      }
      const trail = (chunk.match(TRAILING) ?? [""])[0];
      const raw = trail ? chunk.slice(0, chunk.length - trail.length) : chunk;
      const url = /^www\./i.test(raw) ? "https://" + raw : raw;
      parts.push({ text: raw, url });
      if (trail) parts.push({ text: trail });
      if (!urls.includes(url)) urls.push(url);
    });
  return { parts, urls };
}

function shorten(url: string): string {
  const bare = url.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return bare.length > 46 ? bare.slice(0, 43) + "…" : bare;
}

/** A focusable link that opens in Steam's built-in browser. */
export function LinkButton({ url }: { url: string }) {
  const open = once(() => openExternal(url));
  const { focused, props } = useFocusRing();
  return (
    <Focusable
      onActivate={open}
      onClick={open}
      {...props}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        margin: "0 0 4px",
        padding: "6px 8px",
        borderRadius: 4,
        background: focused ? "rgba(26,159,255,0.4)" : "rgba(26,159,255,0.14)",
        color: ACCENT,
        fontSize: 12,
        wordBreak: "break-all",
        ...ringStyle(focused),
      }}
    >
      <FaExternalLinkAlt size={10} style={{ flexShrink: 0 }} />
      <span>{shorten(url)}</span>
    </Focusable>
  );
}

/** Comment text with links highlighted. The links themselves are opened through LinkButton. */
export function CommentText({ parts }: { parts: CommentPart[] }) {
  return (
    <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, lineHeight: 1.4 }}>
      {parts.map((p, i) =>
        p.url ? (
          <span key={i} style={{ color: ACCENT, textDecoration: "underline" }}>
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </div>
  );
}
