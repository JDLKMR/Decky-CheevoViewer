import { Navigation } from "@decky/ui";

const MEDIA = "https://media.retroachievements.org";
export const SITE = "https://retroachievements.org";

export const mediaUrl = (path?: string | null): string => {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return MEDIA + (path.startsWith("/") ? path : "/" + path);
};

export const badgeUrl = (badge: string, locked: boolean): string =>
  `${MEDIA}/Badge/${badge}${locked ? "_lock" : ""}.png`;

export const fmt = (n: number | string | null | undefined): string => {
  if (n === null || n === undefined || n === "") return "–";
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) ? v.toLocaleString() : String(n);
};

export function parseDate(s?: string | null): number | null {
  if (!s) return null;
  let v = s.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) v = v.replace(" ", "T") + "Z";
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function formatDate(s?: string | null): string {
  const t = parseDate(s);
  if (t === null) return s ?? "";
  return new Date(t).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function timeAgo(s?: string | null): string {
  const t = parseDate(s);
  if (t === null) return s ?? "";
  const secs = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatDate(s);
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

let lastOpen = 0;

/** Opens a link in Steam's built-in browser. */
export function openExternal(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  const now = Date.now();
  if (now - lastOpen < 800) return; // taps can fire both a click and an activate
  lastOpen = now;
  try {
    Navigation.CloseSideMenus();
  } catch (e) {
    console.warn("CheevoViewer: couldn't close side menus", e);
  }
  Navigation.NavigateToExternalWeb(url);
}

/** Wraps a handler so a tap that fires both click and activate only runs once. */
export function once<A extends unknown[]>(fn: (...args: A) => void, windowMs = 350) {
  let last = 0;
  return (...args: A) => {
    const now = Date.now();
    if (now - last < windowMs) return;
    last = now;
    fn(...args);
  };
}
