import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button, Tooltip } from "@heroui/react";
import { restoreElements } from "@excalidraw/excalidraw";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { toggleDark, toggleImages, toggleLedgerMode } from "../../settings/store/ui.slice";
import { useImagesAvailable } from "../../settings/hooks/useImagesAvailable";
import { nameSet, saveStateSet } from "../../whiteboard/store/board.slice";
import type { SaveState } from "../../whiteboard/store/board.slice";
import { maybeBoardApi } from "../../whiteboard/lib/board-api";
import { parseBoardFile, serializeBoard } from "../../whiteboard/lib/board-store";
import {
  BoardIcon,
  CheckIcon,
  EditIcon,
  ExportIcon,
  ImagesOffIcon,
  ImagesOnIcon,
  ImportIcon,
  MoonIcon,
  HighlighterIcon,
  SunIcon,
} from "../../../components/icons";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const SHORTCUT_LABEL = IS_MAC ? "⌘J" : "Ctrl J";

/**
 * Quiet by default, loud only on change: a muted "Saved" at rest, a pulsing
 * dot while writing, an amber dot for unsaved edits — and a brief green
 * check the moment a save actually lands.
 */
function SaveStatus({ state }: { state: SaveState }) {
  const prevRef = useRef(state);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = state;
    if (prev === "saving" && state === "saved") {
      setJustSaved(true);
      const t = window.setTimeout(() => setJustSaved(false), 1400);
      return () => window.clearTimeout(t);
    }
    setJustSaved(false);
  }, [state]);

  const label = state === "unsaved" ? "Unsaved changes" : state === "saving" ? "Saving…" : "Saved";
  const tone =
    state === "unsaved" ? "text-warning" : justSaved ? "text-success" : "text-default-500";

  return (
    <span
      role="status"
      aria-live="polite"
      className={`hidden sm:inline-flex items-center gap-1.5 h-8 text-xs leading-none whitespace-nowrap transition-colors duration-500 ${tone}`}
    >
      <span className="relative inline-flex w-3 h-3 shrink-0 items-center justify-center">
        {state === "saved" ? (
          <CheckIcon
            key={justSaved ? "pop" : "rest"}
            className={`w-3 h-3 ${justSaved ? "save-pop" : ""}`}
            strokeWidth={2.5}
          />
        ) : (
          <span
            className={`w-1.5 h-1.5 rounded-full bg-current ${state === "saving" ? "save-pulse" : ""}`}
          />
        )}
      </span>
      {label}
    </span>
  );
}

function IconAction({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger>
        <Button
          isIconOnly
          variant="ghost"
          size="sm"
          aria-label={label}
          className="text-default-500 hover:text-foreground pointer-coarse:h-11! pointer-coarse:w-11!"
          onPress={onPress}
        >
          {children}
        </Button>
      </Tooltip.Trigger>
      <Tooltip.Content placement="bottom" arrowBoundaryOffset={0}>
        {label}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

export default function TopAppBar() {
  const dispatch = useAppDispatch();
  const dark = useAppSelector((s) => s.ui.dark);
  const boardName = useAppSelector((s) => s.board.name);
  const saveState = useAppSelector((s) => s.board.saveState);
  const ledgerMode = useAppSelector((s) => s.ui.ledgerMode);
  const imagesEnabled = useAppSelector((s) => s.ui.imagesEnabled);
  const imagesAvailable = useImagesAvailable();
  const imagesOn = imagesEnabled && imagesAvailable;
  const imagesLabel = !imagesAvailable
    ? "Pictures unavailable: set GIF_PROVIDER on the server"
    : imagesEnabled
      ? "Pictures on: the agent may add images. Click to turn off"
      : "Pictures off. Click to let the agent add images";
  const runStatus = useAppSelector((s) => s.agent.status);
  const reduceMotion = useReducedMotion();
  const [unreadFlag, setUnread] = useState(false);
  const prevRunStatusRef = useRef(runStatus);
  const ledgerIsOpen = ledgerMode === "open";
  const running = runStatus === "running";
  const unread = unreadFlag && !ledgerIsOpen;
  const aiLabel = ledgerIsOpen ? "Hide agent panel" : "Ask AI";

  const toggleAgentPanel = () => {
    setUnread(false);
    dispatch(toggleLedgerMode());
  };

  // A run that finishes while the panel is hidden leaves an unread dot on the Ask AI button.
  useEffect(() => {
    const prev = prevRunStatusRef.current;
    prevRunStatusRef.current = runStatus;
    if (prev === "running" && runStatus !== "running" && !ledgerIsOpen) setUnread(true);
  }, [runStatus, ledgerIsOpen]);

  // Ctrl/Cmd+J toggles the agent panel from anywhere (Ctrl/Cmd+K is the composer's own focus shortcut).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setUnread(false);
        dispatch(toggleLedgerMode());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch]);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [renamed, setRenamed] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const skipCommitRef = useRef(false);

  useEffect(() => {
    if (!renamed) return;
    const t = window.setTimeout(() => setRenamed(false), 1200);
    return () => window.clearTimeout(t);
  }, [renamed]);

  useEffect(() => {
    if (!importError) return;
    const t = window.setTimeout(() => setImportError(null), 4000);
    return () => window.clearTimeout(t);
  }, [importError]);

  const commitRename = () => {
    const next = draft.trim();
    if (!next || next === boardName) return;
    dispatch(nameSet(next));
    setRenamed(true);
  };

  const startEditing = () => {
    setDraft(boardName);
    setEditing(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      inputRef.current?.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      skipCommitRef.current = true;
      setEditing(false);
    }
  };

  const handleBlur = () => {
    if (skipCommitRef.current) {
      skipCommitRef.current = false;
      return;
    }
    setEditing(false);
    commitRename();
  };

  const exportBoard = () => {
    const api = maybeBoardApi();
    if (!api) return;
    const text = serializeBoard(api.getSceneElements(), api.getAppState(), boardName);
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${boardName.replace(/[^\w\- ]+/g, "").trim() || "board"}.excalidraw`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBoard = async (file: File) => {
    const api = maybeBoardApi();
    if (!api) return;
    try {
      const board = parseBoardFile(await file.text());
      const elements = restoreElements(board.elements, null);
      api.updateScene({
        elements,
        appState: board.appState.viewBackgroundColor ? { viewBackgroundColor: board.appState.viewBackgroundColor } : undefined,
      });
      api.scrollToContent(elements, { fitToViewport: true, animate: true });
      dispatch(nameSet(file.name.replace(/\.excalidraw$/i, "") || board.name));
      dispatch(saveStateSet("unsaved"));
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Couldn't open that file.");
    }
  };

  return (
    <header className="app-chrome relative flex items-center justify-between gap-3 sm:gap-4 px-3 sm:px-4 min-h-[var(--app-topbar-height)] shrink-0 border-b border-divider bg-default-100 text-foreground select-none pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center gap-3 min-w-0">
        {editing ? (
          <span className="inline-flex items-center gap-2 h-8 pl-2.5 pr-2 min-w-0 rounded-[var(--radius)] border border-accent bg-(--surface) dark:bg-default-200/60 ring-3 ring-accent/15">
            <BoardIcon className="w-4 h-4 text-accent shrink-0" />
            <input
              ref={inputRef}
              autoFocus
              value={draft}
              aria-label="Board name"
              spellCheck={false}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              style={{ width: `${Math.max(draft.length, 8) + 1}ch` }}
              className="max-w-[240px] h-full text-[13px] leading-none font-medium text-foreground bg-transparent outline-none"
            />
          </span>
        ) : (
          <Tooltip.Root>
            <Tooltip.Trigger>
              <span
                role="button"
                tabIndex={0}
                aria-label={`Board: ${boardName}. Click to rename`}
                onClick={startEditing}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    startEditing();
                  }
                }}
                className="group inline-flex items-center gap-2 h-8 pl-2.5 pr-2 min-w-0 cursor-pointer rounded-[var(--radius)] border border-divider bg-(--surface) dark:bg-default-200/60 hover:border-default-300 dark:hover:bg-default-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent transition-colors"
              >
                <BoardIcon className="w-4 h-4 text-accent shrink-0" />
                <span className="text-[13px] leading-none font-medium truncate max-w-[220px] py-0.5">
                  {boardName}
                </span>
                {renamed ? (
                  <CheckIcon className="w-3.5 h-3.5 text-success shrink-0 save-pop" strokeWidth={2.5} />
                ) : (
                  <EditIcon className="w-3 h-3 text-default-400 shrink-0 opacity-60 group-hover:opacity-100 group-hover:text-foreground group-focus-visible:opacity-100 transition-[opacity,color]" />
                )}
              </span>
            </Tooltip.Trigger>
            <Tooltip.Content placement="bottom" arrowBoundaryOffset={0}>
              Rename board
            </Tooltip.Content>
          </Tooltip.Root>
        )}
        <SaveStatus state={saveState} />
        {importError && (
          <span role="alert" className="text-xs text-danger truncate">
            {importError}
          </span>
        )}
      </div>

      <div className="flex items-center justify-end gap-1.5 min-w-0">
        <input
          ref={fileRef}
          type="file"
          accept=".excalidraw,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importBoard(file);
          }}
        />
        <IconAction label="Import a board" onPress={() => fileRef.current?.click()}>
          <ImportIcon className="w-4 h-4" />
        </IconAction>
        <IconAction label="Export this board" onPress={exportBoard}>
          <ExportIcon className="w-4 h-4" />
        </IconAction>
        <Tooltip.Root>
          <Tooltip.Trigger>
            <Button
              isIconOnly
              variant="ghost"
              size="sm"
              aria-label={imagesLabel}
              aria-pressed={imagesOn}
              aria-disabled={!imagesAvailable}
              className={`pointer-coarse:h-11! pointer-coarse:w-11! ${imagesOn ? "text-accent" : "text-default-500 hover:text-foreground"} ${imagesAvailable ? "" : "opacity-50"}`}
              onPress={() => imagesAvailable && dispatch(toggleImages())}
            >
              {imagesOn ? <ImagesOnIcon className="w-4 h-4" /> : <ImagesOffIcon className="w-4 h-4" />}
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Content placement="bottom" arrowBoundaryOffset={0}>
            {imagesLabel}
          </Tooltip.Content>
        </Tooltip.Root>
        <IconAction label={dark ? "Light mode" : "Dark mode"} onPress={() => dispatch(toggleDark())}>
          {dark ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
        </IconAction>
        <Tooltip.Root>
          <Tooltip.Trigger>
            <button
              type="button"
              aria-pressed={ledgerIsOpen}
              aria-label={unread ? `${aiLabel} (new answer)` : aiLabel}
              aria-keyshortcuts={IS_MAC ? "Meta+J" : "Control+J"}
              onClick={toggleAgentPanel}
              className={`relative inline-flex items-center gap-1.5 h-8 pointer-coarse:h-11 px-3 rounded-[var(--radius)] border text-[13px] font-medium whitespace-nowrap cursor-pointer transition-[background-color,border-color,color] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                ledgerIsOpen
                  ? "border-accent/45 bg-accent/10 text-foreground hover:bg-accent/15"
                  : "border-divider bg-(--surface) dark:bg-default-200/60 text-foreground hover:border-default-300 hover:bg-default-50 dark:hover:bg-default-200"
              }`}
            >
              <motion.span
                className="inline-flex text-accent"
                animate={running && !reduceMotion ? { rotate: [0, 18, -12, 0], scale: [1, 1.12, 1] } : { rotate: 0, scale: 1 }}
                transition={running ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
              >
                <HighlighterIcon className="w-3.5 h-3.5" />
              </motion.span>
              <span className="hidden sm:inline leading-none">{running ? "Working…" : "Ask AI"}</span>
              <AnimatePresence>
                {unread && (
                  <motion.span
                    aria-hidden
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 600, damping: 22 }}
                    className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-accent ring-2 ring-default-100"
                  />
                )}
              </AnimatePresence>
            </button>
          </Tooltip.Trigger>
          <Tooltip.Content placement="bottom" arrowBoundaryOffset={0}>
            {aiLabel} · {SHORTCUT_LABEL}
          </Tooltip.Content>
        </Tooltip.Root>
      </div>
    </header>
  );
}
