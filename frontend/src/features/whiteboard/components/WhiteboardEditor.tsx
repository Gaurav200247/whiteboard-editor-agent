import { useEffect, useRef, useState } from "react";
import {
  Excalidraw,
  convertToExcalidrawElements,
  restoreElements,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { loadBoard, saveBoard } from "../lib/board-store";
import { sceneSignature } from "../lib/scene-signature";
import { notifyBoardChange, setBoardApi } from "../lib/board-api";
import { DEMO_BOARD } from "../mock/demo-board";
import { nameSet, readySet, saveStateSet } from "../store/board.slice";

const SAVE_DEBOUNCE_MS = 500;

interface Initial {
  elements: readonly ExcalidrawElement[];
  viewBackgroundColor?: string;
}

export default function WhiteboardEditor() {
  const dispatch = useAppDispatch();
  const dark = useAppSelector((s) => s.ui.dark);
  const name = useAppSelector((s) => s.board.name);
  const [initial, setInitial] = useState<Initial | null>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const nameRef = useRef(name);
  const saveTimer = useRef<number | undefined>(undefined);
  const lastSignature = useRef<number | null>(null);
  // Excalidraw has no "mounted" hook; its first onChange is the first moment view changes take effect.
  const pendingFit = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await loadBoard();
      if (cancelled) return;
      if (saved) {
        dispatch(nameSet(saved.name));
        setInitial({
          elements: restoreElements(saved.elements, null),
          viewBackgroundColor: saved.appState.viewBackgroundColor,
        });
      } else {
        dispatch(nameSet("Checkout service"));
        setInitial({ elements: convertToExcalidrawElements(DEMO_BOARD, { regenerateIds: false }) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  useEffect(
    () => () => {
      window.clearTimeout(saveTimer.current);
      setBoardApi(null);
      dispatch(readySet(false));
    },
    [dispatch],
  );

  const persist = () => {
    const api = apiRef.current;
    if (!api) return;
    dirty.current = false;
    dispatch(saveStateSet("saving"));
    saveBoard(api.getSceneElements(), api.getAppState(), nameRef.current)
      .then(() => dispatch(saveStateSet("saved")))
      .catch(() => dispatch(saveStateSet("unsaved")));
  };

  // An edit made within the debounce window still reaches storage as the page goes away.
  useEffect(() => {
    const flush = () => {
      if (dirty.current) persist();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Renaming the board saves it too.
  useEffect(() => {
    if (apiRef.current && lastSignature.current !== null) persist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const handleChange = (elements: readonly ExcalidrawElement[]) => {
    notifyBoardChange();
    if (pendingFit.current && apiRef.current) {
      pendingFit.current = false;
      apiRef.current.scrollToContent(elements, { fitToViewport: true, viewportZoomFactor: 0.8 });
    }
    const signature = sceneSignature(elements);
    if (lastSignature.current === null) {
      lastSignature.current = signature;
      return;
    }
    if (signature === lastSignature.current) return;
    lastSignature.current = signature;
    dispatch(saveStateSet("unsaved"));
    dirty.current = true;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(persist, SAVE_DEBOUNCE_MS);
  };

  if (!initial) return <div className="excalidraw-host" aria-busy="true" />;

  return (
    <div className="excalidraw-host">
      <Excalidraw
        theme={dark ? "dark" : "light"}
        initialData={{
          elements: initial.elements,
          appState: {
            viewBackgroundColor: initial.viewBackgroundColor,
            currentItemRoughness: 0,
            currentItemFontFamily: 2,
            currentItemStrokeWidth: 2,
            currentItemFillStyle: "solid",
            currentItemRoundness: "round",
          },
          scrollToContent: true,
        }}
        excalidrawAPI={(api) => {
          apiRef.current = api;
          setBoardApi(api);
          dispatch(readySet(true));
          pendingFit.current = true;
        }}
        onChange={handleChange}
      />
    </div>
  );
}
