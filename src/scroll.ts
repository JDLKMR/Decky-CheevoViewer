import { useEffect, useRef } from "react";

// Remembers where you were scrolled and what was focused, per view, so reopening the QAM or
// stepping back from a detail page puts you back where you were.
const scrollPos = new Map<string, number>();
const focusIds = new Map<string, string>();
let currentKey = "";
let restoring = false;
let restoreGen = 0;
let activeScroller: HTMLElement | null = null;
let lastInputAt = 0;

function saveScroll() {
  const s = activeScroller;
  if (!s || restoring || !s.isConnected || s.clientHeight === 0) return;
  const top = s.scrollTop;
  const prev = scrollPos.get(currentKey) ?? 0;
  // A jump to the very top that nobody asked for is Steam resetting the panel, not the user.
  if (top < 2 && prev > 100 && Date.now() - lastInputAt > 600) return;
  scrollPos.set(currentKey, top);
}

export function rememberFocus(id: string) {
  lastInputAt = Date.now();
  if (restoring || !currentKey) return;
  focusIds.set(currentKey, id);
  // Steam scrolls the focused row into view just after focus lands, so read the result a moment later.
  window.setTimeout(() => saveScroll(), 220);
}

function findScroller(from: HTMLElement | null): HTMLElement | null {
  let el = from?.parentElement ?? null;
  while (el) {
    const oy = getComputedStyle(el).overflowY;
    if (oy === "auto" || oy === "scroll") return el;
    el = el.parentElement;
  }
  return null;
}

function takeFocus(el: HTMLElement) {
  const anyEl = el as unknown as { TakeFocus?: () => void };
  try {
    if (typeof anyEl.TakeFocus === "function") {
      anyEl.TakeFocus();
      return;
    }
  } catch (e) {
    console.warn("CheevoViewer: TakeFocus failed", e);
  }
  try {
    el.focus({ preventScroll: true });
  } catch (e) {
    console.warn("CheevoViewer: focus failed", e);
  }
}

/** Call with an element near the top of the plugin content so the scroll container can be found. */
export function useViewMemory(viewKey: string, enabled: boolean) {
  const marker = useRef<HTMLDivElement>(null);

  if (currentKey !== viewKey) {
    currentKey = viewKey;
    restoring = true;
  }

  // Keep saving the scroll position as it changes.
  useEffect(() => {
    if (!enabled) return;
    const scroller = findScroller(marker.current);
    if (!scroller) return;
    activeScroller = scroller;
    const onScroll = () => saveScroll();
    const onInput = () => {
      lastInputAt = Date.now();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    for (const ev of ["wheel", "touchstart", "pointerdown"]) scroller.addEventListener(ev, onInput, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      for (const ev of ["wheel", "touchstart", "pointerdown"]) scroller.removeEventListener(ev, onInput);
      if (activeScroller === scroller) activeScroller = null;
    };
  }, [enabled]);

  // Restore position when the panel opens or the view changes. Steam restores the scroll position
  // itself when the panel reopens at the same height, so on open this only steps in if it didn't.
  // Focus is never touched while the cursor is still on the QAM's icon column (taking focus then
  // would steal it). Once focus lands inside the panel, wherever it lands, it is sent back to the
  // row you left off on, because Steam's own landing spot is the top control and its next
  // scroll-into-view would drag the view back up there.
  const firstRun = useRef(true);
  useEffect(() => {
    if (!enabled) return;
    const isMount = firstRun.current;
    firstRun.current = false;
    restoring = true;
    const gen = ++restoreGen;
    const targetScroll = scrollPos.get(viewKey) ?? 0;
    const targetFocus = isMount ? undefined : focusIds.get(viewKey);
    const savedFocus = isMount ? focusIds.get(viewKey) : undefined;
    let ticks = 0;
    let applied = false;
    let timer = 0;
    // Set when the row we're sending focus to isn't visible at the saved scroll offset; in that
    // case the scroll Steam does to reveal the row wins over the saved offset.
    let yieldScroll = false;

    const release = () => {
      window.setTimeout(() => {
        if (gen === restoreGen) restoring = false;
      }, 250);
    };
    const stop = () => {
      window.clearInterval(timer);
      release();
    };

    timer = window.setInterval(() => {
      ticks++;
      const scroller = findScroller(marker.current);
      if (!scroller) {
        if (ticks > 40) stop();
        return;
      }
      const tallEnough = scroller.scrollHeight - scroller.clientHeight >= targetScroll - 1;

      if (!applied) {
        const focusEl = targetFocus
          ? ((marker.current?.ownerDocument ?? document).querySelector(`[data-cv-id="${targetFocus}"]`) as HTMLElement | null)
          : null;
        const ready = ticks >= 3 && tallEnough && (!targetFocus || !!focusEl || ticks > 10);
        if (!ready && ticks <= 40) return;
        applied = true;
        if (focusEl) takeFocus(focusEl);
        if (!isMount || Math.abs(scroller.scrollTop - targetScroll) > 4) scroller.scrollTop = targetScroll;
        if (!isMount) {
          stop();
          return;
        }
      }

      // On open, Steam may scroll to the top again shortly after (its own first focus), so
      // re-check for a moment and put the position back if that happened.
      if (isMount && !yieldScroll && targetScroll > 2 && tallEnough && Math.abs(scroller.scrollTop - targetScroll) > 4 && ticks <= 12) {
        scroller.scrollTop = targetScroll;
      }
      if (ticks > 12) stop();
    }, 100);

    const container = marker.current?.parentElement ?? null;
    const timers: number[] = [];
    let entered = false;
    let redirecting = false;
    let cancelled = false;
    let lastTakeAt = 0;
    let redirectGen = 0;
    let watch = 0;

    // Focus just landed in the panel from outside (Steam picks its own control, usually the tabs
    // at the top). Move it to the row you left off on and put the scroll offset back.
    const enterPanel = () => {
      if (entered) return;
      entered = true;
      window.clearInterval(watch);
      if (!savedFocus || !container) return;
      restoring = true;
      redirecting = true;
      redirectGen = ++restoreGen;
      const g = redirectGen;
      const attempt = () => {
        if (cancelled || g !== restoreGen) return;
        const el = container.querySelector(`[data-cv-id="${savedFocus}"]`) as HTMLElement | null;
        if (!el) return;
        const active = container.ownerDocument.activeElement as HTMLElement | null;
        const onRow = !!active && (active === el || el.contains(active));
        if (!onRow) {
          lastTakeAt = Date.now();
          takeFocus(el);
        }
        // Taking focus makes Steam scroll the row into view; put the saved offset back if the row
        // is still visible there.
        const s = findScroller(marker.current);
        if (!s || targetScroll <= 2 || s.scrollHeight - s.clientHeight < targetScroll - 1) return;
        const rowTop = el.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop;
        const visible = rowTop >= targetScroll - 4 && rowTop + el.offsetHeight <= targetScroll + s.clientHeight + 4;
        yieldScroll = !visible;
        if (visible && Math.abs(s.scrollTop - targetScroll) > 4) s.scrollTop = targetScroll;
      };
      // A few quick retries in case Steam re-focuses its own control right after ours. They stop
      // as soon as focus moves somewhere else on its own accord (see onFocusIn).
      for (const delay of [0, 120, 300]) timers.push(window.setTimeout(attempt, delay));
      timers.push(
        window.setTimeout(() => {
          redirecting = false;
          if (g === restoreGen) restoring = false;
        }, 700)
      );
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!entered) {
        const from = e.relatedTarget as Node | null;
        if (from && container && container.contains(from)) return; // moving around inside
        enterPanel();
        return;
      }
      // Focus moved after our redirect and it wasn't our doing: that's you pressing a direction,
      // so stop retrying (otherwise a retry would yank the cursor back) and let it stand.
      if (redirecting && !cancelled && target && Date.now() - lastTakeAt > 50) {
        const row = container?.querySelector(`[data-cv-id="${savedFocus}"]`);
        if (row && (target === row || row.contains(target))) return;
        cancelled = true;
        redirecting = false;
        if (redirectGen === restoreGen) restoring = false;
        const id = target.closest("[data-cv-id]")?.getAttribute("data-cv-id");
        if (id) rememberFocus(id);
      }
    };

    if (isMount && container) {
      container.addEventListener("focusin", onFocusIn);
      // When the QAM reopens, Steam can put focus into the panel before this effect runs or
      // before the first event we'd see, so also check where focus is for the first couple of seconds.
      const check = () => {
        const a = container.ownerDocument.activeElement as HTMLElement | null;
        if (a && a !== container && container.contains(a)) enterPanel();
      };
      check();
      let polls = 0;
      watch = window.setInterval(() => {
        polls++;
        check();
        if (polls >= 40) window.clearInterval(watch);
      }, 50);
    }

    return () => {
      stop();
      window.clearInterval(watch);
      container?.removeEventListener("focusin", onFocusIn);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [viewKey, enabled]);

  return marker;
}
