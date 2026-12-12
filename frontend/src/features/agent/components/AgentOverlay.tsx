import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { maybeBoardApi, onBoardChange } from "../../whiteboard/lib/board-api";
import { buildSceneIndex } from "../../whiteboard/tools/utils";
import { overlayClosed } from "../store/agent.slice";
import { elementsRect, isInView, sceneToScreen, type PixelRect, type ViewState } from "../lib/board-position";
import { runBubbleAction } from "../lib/engine";
import { useElapsed } from "../lib/use-elapsed";
import { AgentIcon, CheckIcon, UndoIcon, XIcon } from "./icons";
import { Markdown } from "./Markdown";

interface ActiveFlash {
  id: string;
  kind: "scan" | "write";
  /** In scene coordinates, so it keeps its place while the board is panned or zoomed. */
  scene: PixelRect;
}

const FLASH_MS = { scan: 2300, write: 1500 } as const;
// Space on the board taken by the toolbar (top) and the floating input (bottom): targets are kept clear of them.
const REVEAL_MARGIN = { top: 76, bottom: 112, left: 24, right: 24 } as const;
const TOP_SAFE = 72;
const FOCUS_PAD = 4;
// A finished answer docks above the floating input at this share of its width.
const DOCK_WIDTH_SHARE = 0.8;
const DOCK_MIN_WIDTH = 300;
const DOCK_GAP = 10;
const MAX_OUTLINES = 8;
const NO_ELEMENTS: readonly ExcalidrawElement[] = [];

function readView(): { view: ViewState; elements: readonly ExcalidrawElement[] } | null {
  const api = maybeBoardApi();
  if (!api) return null;
  const s = api.getAppState();
  // The overlay shares its parent with the canvas, so screen positions are relative to it: no page offset.
  return {
    view: { scrollX: s.scrollX, scrollY: s.scrollY, zoom: s.zoom.value, offsetLeft: 0, offsetTop: 0 },
    elements: api.getSceneElements(),
  };
}

/**
 * Everything the agent draws on top of the Excalidraw canvas: outlines around
 * what it is working on, flashes when it reads or changes something, markers
 * on changed elements, and the answer bubble. Positions are worked out from
 * the board's scroll and zoom on every render, and the board's own change
 * events drive a re-render, so the overlay tracks panning and zooming.
 */
export function AgentOverlay({ wrapRef }: { wrapRef: React.RefObject<HTMLDivElement | null> }) {
  const dispatch = useAppDispatch();
  const dismissed = useAppSelector((s) => s.agent.overlayClosed);
  const focusState = useAppSelector((s) => s.agent.boardFocus);
  const focus = dismissed ? null : focusState;
  const bubble = useAppSelector((s) => s.agent.bubble);
  const awaitingConfirmation = useAppSelector((s) => s.agent.confirmation !== null);
  const status = useAppSelector((s) => s.agent.status);
  const flashesState = useAppSelector((s) => s.agent.flashes);
  const changedIds = useAppSelector((s) => s.agent.changedIds);
  const startedAt = useAppSelector((s) => s.agent.startedAt);
  const finishedElapsed = useAppSelector((s) => s.agent.finishedElapsed);
  const revealSeq = useAppSelector((s) => s.agent.revealSeq);
  const elapsed = useElapsed(startedAt, finishedElapsed, status === "running");

  const bubbleRef = useRef<HTMLDivElement>(null);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [activeFlashes, setActiveFlashes] = useState<ActiveFlash[]>([]);
  const seenFlashIds = useRef(new Set<string>());
  const lastFocusKey = useRef<string | null>(null);
  const lastReveal = useRef(revealSeq);

  // Re-render on every board change (pan, zoom, edits) and when the container resizes.
  useEffect(() => {
    let raf = 0;
    const bump = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setLayoutVersion((v) => v + 1));
    };
    const off = onBoardChange(bump);
    const ro = new ResizeObserver(bump);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => {
      cancelAnimationFrame(raf);
      off();
      ro.disconnect();
    };
  }, [wrapRef]);

  // layoutVersion is read so this runs again after the board changes.
  void layoutVersion;
  const measured = readView();
  const view = measured?.view ?? null;
  const elements = measured?.elements ?? NO_ELEMENTS;

  const screen = (rect: PixelRect | null) => (rect && view ? sceneToScreen(rect, view) : null);

  const focusIds = focus?.ids ?? [];
  const union = screen(elementsRect(elements, focusIds, FOCUS_PAD));
  // Arrows are outlined only when nothing else is: their boxes span empty space and say little.
  const shapeIds = new Set(elements.filter((e) => focusIds.includes(e.id) && e.type !== "arrow").map((e) => e.id));
  const outlineIds = shapeIds.size ? focusIds.filter((id) => shapeIds.has(id)) : focusIds;
  // Many elements read better as one box around them all than as a pile of small ones.
  const outlines =
    focus && view
      ? outlineIds.length > MAX_OUTLINES
        ? union
          ? [{ id: "all", r: union, approved: false }]
          : []
        : outlineIds.flatMap((id) => {
            const r = screen(elementsRect(elements, [id], FOCUS_PAD));
            return r ? [{ id, r, approved: focus.approved?.includes(id) ?? false }] : [];
          })
      : [];

  const markers = useMemo(() => {
    if (!changedIds.length || !view) return [];
    const index = buildSceneIndex(elements);
    const ids = changedIds.flatMap((a) => {
      const item = index.byAlias.get(a);
      return item && item.type !== "arrow" ? item.rawId : [];
    });
    return [...new Set(ids)].flatMap((id) => {
      const r = screen(elementsRect(elements, [id], 0));
      return r ? [{ id, r }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changedIds, elements, view?.scrollX, view?.scrollY, view?.zoom]);

  // Scroll to the target when it changes or a reveal is asked for (a confirmation, reopening the overlay), unless it is already clear.
  const focusKey = focus ? `${focus.kind}:${focus.ids.join(",")}` : null;
  useEffect(() => {
    const api = maybeBoardApi();
    const container = wrapRef.current;
    if (!api || !container || !focus || !union) {
      lastFocusKey.current = focusKey;
      return;
    }
    const revealAsked = lastReveal.current !== revealSeq;
    if (lastFocusKey.current !== focusKey || revealAsked) {
      lastFocusKey.current = focusKey;
      lastReveal.current = revealSeq;
      const viewport = { width: container.clientWidth, height: container.clientHeight };
      if (!isInView(union, viewport, REVEAL_MARGIN)) {
        const targets = api.getSceneElements().filter((e) => focus.ids.includes(e.id));
        if (targets.length) api.scrollToContent(targets, { animate: true, duration: 450 });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, revealSeq]);

  // Flashes: each new entry in the redux log pulses its elements for a moment.
  useEffect(() => {
    const api = maybeBoardApi();
    if (!api) return;
    const live = api.getSceneElements();
    const added: ActiveFlash[] = [];
    for (const f of flashesState) {
      if (seenFlashIds.current.has(f.id)) continue;
      seenFlashIds.current.add(f.id);
      const scene = elementsRect(live, f.ids, FOCUS_PAD);
      if (scene) added.push({ id: f.id, kind: f.kind, scene });
    }
    if (!added.length) return;
    // Mirrors an ever-growing external log (redux `flashes`) into transient, self-expiring local state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveFlashes((prev) => [...prev, ...added]);
    for (const f of added) {
      setTimeout(() => setActiveFlashes((prev) => prev.filter((x) => x.id !== f.id)), FLASH_MS[f.kind]);
    }
  }, [flashesState]);

  function placeBubble(focusRect: PixelRect | null) {
    const container = wrapRef.current;
    const el = bubbleRef.current;
    if (!container || !el) return;
    const vw = container.clientWidth;
    const vh = container.clientHeight;
    const bw = el.offsetWidth || 340;
    const bh = el.offsetHeight || 120;
    el.style.width = "";
    if (vw <= 640) {
      el.style.setProperty("--bx", "10px");
      el.style.setProperty("--by", `${TOP_SAFE + 8}px`);
      return;
    }
    const input = container.querySelector<HTMLElement>(".command");
    if (input && (bubble.mode === "answer" || bubble.mode === "error")) {
      const containerRect = container.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      const width = Math.max(DOCK_MIN_WIDTH, Math.round(inputRect.width * DOCK_WIDTH_SHARE));
      el.style.width = `${width}px`;
      const x = inputRect.left - containerRect.left + (inputRect.width - width) / 2;
      const y = Math.max(TOP_SAFE + 8, inputRect.top - containerRect.top - el.offsetHeight - DOCK_GAP);
      el.style.setProperty("--bx", `${x}px`);
      el.style.setProperty("--by", `${y}px`);
      return;
    }
    if (!focusRect) {
      el.style.setProperty("--bx", `${Math.max(16, (vw - bw) / 2)}px`);
      el.style.setProperty("--by", `${Math.max(TOP_SAFE + 16, vh - bh - 96)}px`);
      return;
    }
    let x = focusRect.x + focusRect.w + 16;
    let y = focusRect.y - 4;
    if (x + bw > vw - 16) x = focusRect.x - bw - 16;
    if (x < 56) {
      x = Math.min(vw - bw - 16, Math.max(56, focusRect.x + 24));
      y = focusRect.y + 44;
    }
    y = Math.max(TOP_SAFE + 8, Math.min(y, vh - bh - 96));
    el.style.setProperty("--bx", `${x}px`);
    el.style.setProperty("--by", `${y}px`);
  }

  // The bubble sits beside what the agent is working on, or docks above the input once it has answered.
  const unionKey = union ? `${Math.round(union.left)},${Math.round(union.top)},${Math.round(union.width)},${Math.round(union.height)}` : "";
  useLayoutEffect(() => {
    placeBubble(union ? { x: union.left, y: union.top, w: union.width, h: union.height } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubble.lines, bubble.mode, bubble.now, bubble.actions, dismissed, unionKey]);

  // While the confirmation card is up it is the only thing that needs attention, so the bubble steps aside.
  const bubbleVisible =
    !dismissed && !awaitingConfirmation && status !== "idle" && (bubble.lines.some(Boolean) || !!bubble.now || bubble.actions.length > 0);

  const flagBelow = !!union && union.top - 25 < TOP_SAFE;

  return (
    <>
      <div className="overlay-clip">
        {activeFlashes.map((f) => {
          const r = screen(f.scene);
          if (!r) return null;
          return (
            <div
              key={f.id}
              className={f.kind === "scan" ? "scan-flash" : "write-flash"}
              style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
            />
          );
        })}
        <div className="cmarks">
          {markers.map((m) => (
            <i key={m.id} className="cmark" style={{ left: m.r.left + m.r.width - 8, top: m.r.top }} />
          ))}
        </div>
        {focus &&
          outlines.map((o) => (
            <div
              key={o.id}
              className="sel on"
              data-kind={focus.kind}
              data-approved={o.approved || undefined}
              style={{ left: o.r.left, top: o.r.top, width: o.r.width, height: o.r.height }}
            >
              <i className="sweep" />
              {outlines.length === 1 && <i className="handle" />}
            </div>
          ))}
        {focus && union && (
          <div
            className={`flag on${flagBelow ? " below" : ""}`}
            data-kind={focus.kind}
            style={{ left: Math.max(0, union.left), top: flagBelow ? union.top + union.height + 4 : union.top - 25 }}
          >
            <AgentIcon className="i" />
            <span>Agent</span>
            <span className="flag-what">{focus.label}</span>
          </div>
        )}
      </div>

      <div className={`bubble${bubbleVisible ? " on" : ""}`} data-mode={bubble.mode} ref={bubbleRef} role="status" aria-live="polite">
        <div className="bb-head">
          <span className="orb">
            <AgentIcon className="i" />
          </span>
          <span className="bb-title">{bubble.title || "Thinking"}</span>
          {elapsed && <span className="bb-time">{elapsed}</span>}
          <button type="button" className="bb-close" aria-label="Close" title="Close" onClick={() => dispatch(overlayClosed())}>
            <XIcon className="i" />
          </button>
        </div>
        <div className="bb-body">
          {bubble.mode === "answer" ? (
            <Markdown>{bubble.lines.join("\n")}</Markdown>
          ) : (
            bubble.lines.map((line, i) => (
              <Markdown key={i} className="bb-line">
                {line}
              </Markdown>
            ))
          )}
        </div>
        {bubble.now && (
          <div className="bb-now">
            {status === "failed" ? (
              <XIcon className="okk" style={{ color: "var(--err)" }} width={12} height={12} />
            ) : bubble.nowDone ? (
              <CheckIcon className="okk" width={12} height={12} />
            ) : (
              <span className="spin" />
            )}
            {bubble.now}
          </div>
        )}
        {bubble.actions.length > 0 && (
          <div className="bb-actions">
            {bubble.actions.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`btn${a.variant === "primary" ? " primary" : ""}`}
                onClick={() => runBubbleAction(a.id)}
              >
                {a.icon === "undo" && <UndoIcon className="i" />}
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
