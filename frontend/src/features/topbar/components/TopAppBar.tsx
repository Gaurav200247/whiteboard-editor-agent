import { useEffect, useRef, useState } from "react";
import { Button, Tooltip } from "@heroui/react";
import { restoreElements } from "@excalidraw/excalidraw";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { toggleDark } from "../../settings/store/ui.slice";
import { nameSet, saveStateSet } from "../../whiteboard/store/board.slice";
import type { SaveState } from "../../whiteboard/store/board.slice";
import { maybeBoardApi } from "../../whiteboard/lib/board-api";
import { parseBoardFile, serializeBoard } from "../../whiteboard/lib/board-store";
import {
  BoardIcon,
  CheckIcon,
  EditIcon,
  ExportIcon,
  ImportIcon,
  MoonIcon,
  SunIcon,
} from "../../../components/icons";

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
        <IconAction label={dark ? "Light mode" : "Dark mode"} onPress={() => dispatch(toggleDark())}>
          {dark ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
        </IconAction>
      </div>
    </header>
  );
}
