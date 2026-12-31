import { ButtonItem, DialogButton, Focusable, PanelSectionRow, Spinner, useQuickAccessVisible } from "@decky/ui";
import { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaChevronDown, FaChevronUp } from "react-icons/fa";
import { Result, Err } from "../api";
import { rememberFocus } from "../scroll";

export const MUTED = "rgba(255,255,255,0.62)";
export const ACCENT = "#1a9fff";

/** Tracks gamepad/keyboard focus so rows can draw their own highlight. */
export function useFocusRing(focusId?: string) {
  const [focused, setFocused] = useState(false);
  const on = () => {
    setFocused(true);
    if (focusId) rememberFocus(focusId);
  };
  const off = () => setFocused(false);
  const props = {
    onFocus: on,
    onBlur: off,
    onGamepadFocus: on,
    onGamepadBlur: off,
  };
  return { focused, props };
}

export const ringStyle = (focused: boolean): CSSProperties =>
  focused ? { outline: "2px solid #ffffff", outlineOffset: -2 } : {};

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <PanelSectionRow>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", color: MUTED, fontSize: 13 }}>
        <Spinner style={{ width: 18, height: 18 }} />
        {label}
      </div>
    </PanelSectionRow>
  );
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <>
      <PanelSectionRow>
        <div style={{ color: "#ff8a80", fontSize: 12, lineHeight: 1.35 }}>{error}</div>
      </PanelSectionRow>
      {onRetry && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={onRetry}>
            Try Again
          </ButtonItem>
        </PanelSectionRow>
      )}
    </>
  );
}

export function Note({ children, topGap = 0 }: { children: ReactNode; topGap?: number }) {
  return (
    <PanelSectionRow>
      <div style={{ color: MUTED, fontSize: 12, lineHeight: 1.35, marginTop: topGap }}>{children}</div>
    </PanelSectionRow>
  );
}

export function Chip({ children, color = "rgba(255,255,255,0.14)" }: { children: ReactNode; color?: string }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 600,
        padding: "1px 6px",
        borderRadius: 8,
        background: color,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export function ListRow({
  onActivate,
  children,
  dim,
  highlight,
  focusId,
}: {
  onActivate?: () => void;
  children: ReactNode;
  dim?: boolean;
  highlight?: boolean;
  focusId?: string;
}) {
  const last = useRef(0);
  const { focused, props } = useFocusRing(focusId);
  const run = () => {
    const now = Date.now();
    if (now - last.current < 350) return; // a tap can fire both click and activate
    last.current = now;
    onActivate?.();
  };
  const style: CSSProperties = {
    display: "flex",
    gap: 10,
    alignItems: "center",
    padding: "6px 8px",
    borderRadius: 4,
    background: focused ? "rgba(255,255,255,0.22)" : highlight ? "rgba(26,159,255,0.18)" : "rgba(255,255,255,0.05)",
    marginBottom: 4,
    opacity: dim && !focused ? 0.6 : 1,
    width: "100%",
    boxSizing: "border-box",
    ...ringStyle(focused),
  };
  return (
    <Focusable onActivate={run} onClick={run} style={style} data-cv-id={focusId} {...props}>
      {children}
    </Focusable>
  );
}

/** A focusable block of plain content, so the controller can step through it and scroll. */
export function FocusBlock({ children, focusId }: { children: ReactNode; focusId?: string }) {
  const { focused, props } = useFocusRing(focusId);
  return (
    <Focusable
      // Steam only treats an element as focusable when it can be activated, so give it a no-op.
      onActivate={() => {}}
      data-cv-id={focusId}
      {...props}
      style={{
        padding: "6px 8px",
        borderRadius: 4,
        marginBottom: 4,
        width: "100%",
        boxSizing: "border-box",
        background: focused ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.05)",
        ...ringStyle(focused),
      }}
    >
      {children}
    </Focusable>
  );
}

/** A compact button used for tabs and view choices; the active one is filled blue. */
export function SegButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  const { focused, props } = useFocusRing();
  return (
    <DialogButton
      onClick={onClick}
      {...props}
      style={{
        flex: 1,
        minWidth: 0,
        padding: "8px 0",
        fontSize: 13,
        background: focused ? (active ? "#3db0ff" : "rgba(255,255,255,0.3)") : active ? "#1a9fff" : undefined,
        color: active || focused ? "#fff" : undefined,
        fontWeight: active ? 700 : 500,
        ...ringStyle(focused),
      }}
    >
      {label}
    </DialogButton>
  );
}

export function BackButton({ label = "Back", onBack }: { label?: string; onBack: () => void }) {
  return (
    <PanelSectionRow>
      <DialogButton
        onClick={onBack}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minWidth: 0, padding: "8px 12px" }}
      >
        <FaArrowLeft size={12} />
        {label}
      </DialogButton>
    </PanelSectionRow>
  );
}

export const clamp = (lines: number): CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  wordBreak: "break-word",
});

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, padding: "3px 0" }}>
      <span style={{ color: MUTED }}>{label}</span>
      <span style={{ fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  );
}

export function ShowMore({ onClick, label = "Show More" }: { onClick: () => void; label?: string }) {
  return (
    <PanelSectionRow>
      <ButtonItem layout="below" onClick={onClick}>
        {label}
      </ButtonItem>
    </PanelSectionRow>
  );
}

// Results are kept for the session so reopening the panel can draw the page straight away
// (a loading placeholder would shrink the page and reset the scroll position).
const resultCache = new Map<string, unknown>();

export function clearResultCache() {
  resultCache.clear();
}

/**
 * Runs an async call and tracks loading and result state. Re-runs when deps change, and with
 * refreshOnOpen also each time the QAM is opened again (the panel can stay mounted while it's closed).
 */
export function useResult<T>(fn: () => Promise<Result<T>>, deps: unknown[], cacheKey?: string, refreshOnOpen = false) {
  const visible = useQuickAccessVisible();
  const active = !refreshOnOpen || visible;
  const key = cacheKey ?? null;
  type State = { key: string | null; loading: boolean; res: Result<T> | null };
  const fromCache = (k: string | null): State => {
    const c = k ? (resultCache.get(k) as Result<T> | undefined) : undefined;
    return { key: k, loading: !c, res: c ?? null };
  };
  const [state, setState] = useState<State>(() => fromCache(key));
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  // If the key just changed, show that key's cached result right away instead of the old one.
  const view = state.key === key ? state : fromCache(key);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setState(fromCache(key));
    fnRef
      .current()
      .then((res) => {
        if (res.ok && key) resultCache.set(key, res);
        // A failed background refresh keeps the data already on screen.
        const kept = !res.ok && refreshOnOpen && key ? (resultCache.get(key) as Result<T> | undefined) : undefined;
        if (alive) setState({ key, loading: false, res: kept ?? res });
      })
      .catch((e) => {
        const err: Err = { ok: false, error: `Something went wrong: ${String(e)}` };
        const kept = refreshOnOpen && key ? (resultCache.get(key) as Result<T> | undefined) : undefined;
        if (alive) setState({ key, loading: false, res: kept ?? err });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, active]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { loading: view.loading, res: view.res, reload };
}

/** A button that opens a list of options in place; picking one closes it. No popup menu involved. */
export function InlinePicker<T extends string | number>({
  title,
  options,
  value,
  onChange,
  trailing,
  topGap = 0,
}: {
  title: string;
  options: { data: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  trailing?: ReactNode;
  /** Extra space above the picker's title, in px. */
  topGap?: number;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.data === value);
  return (
    <>
      <PanelSectionRow>
        <Focusable
          style={{ display: "flex", gap: 10, alignItems: "flex-end", width: "100%", marginTop: topGap }}
          flow-children="horizontal"
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: MUTED, marginBottom: 2 }}>{title}</div>
            <DialogButton
              onClick={() => setOpen((o) => !o)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                width: "100%",
                minWidth: 0,
                padding: "8px 12px",
                fontSize: 13,
                textAlign: "left",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {current?.label ?? "Choose"}
              </span>
              {open ? <FaChevronUp size={11} style={{ flexShrink: 0, opacity: 0.7 }} /> : <FaChevronDown size={11} style={{ flexShrink: 0, opacity: 0.7 }} />}
            </DialogButton>
          </div>
          {trailing}
        </Focusable>
      </PanelSectionRow>
      {open &&
        options.map((o) => (
          <PanelSectionRow key={String(o.data)}>
            <ListRow
              highlight={o.data === value}
              onActivate={() => {
                onChange(o.data);
                setOpen(false);
              }}
            >
              <div style={{ fontSize: 13, fontWeight: o.data === value ? 700 : 500 }}>{o.label}</div>
            </ListRow>
          </PanelSectionRow>
        ))}
    </>
  );
}
