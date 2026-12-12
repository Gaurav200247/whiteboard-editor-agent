// The socket connection to the backend harness: session id, connect,
// register-frontend. Event handling lives in `engine.ts`; this module is
// only the transport.

import { io, type Socket } from "socket.io-client";
import { BASE_URL } from "../../../api";

const SESSION_STORAGE_KEY = "whiteboard-agent-session-id";
const CHANNEL_NAME = "whiteboard-agent-session";
const CLAIM_WAIT_MS = 150;
const TAB_ID = crypto.randomUUID();

function readStoredId(): string | null {
  try {
    return sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null; // Blocked storage: an in-memory id is used for this tab.
  }
}

function storeId(id: string): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, id);
  } catch {
    // The id still works for this tab's lifetime.
  }
}

let memoryId: string | null = null;

/** Per-tab session id: generated once per tab, not per socket connection, so a run survives a reconnect. */
export function getSessionId(): string {
  const id = readStoredId() ?? memoryId ?? crypto.randomUUID();
  memoryId = id;
  storeId(id);
  return id;
}

interface ClaimMessage {
  type: "claim" | "taken";
  id: string;
  from: string;
  to?: string;
}

/**
 * "Duplicate tab" copies sessionStorage, so two tabs can start with one session
 * id and the backend would send one tab's tool calls to the other. A new tab
 * claims its id on a broadcast channel; a tab that already holds it answers,
 * and the newcomer takes a fresh id before it registers.
 */
function claimSession(): Promise<void> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve();
  const channel = new BroadcastChannel(CHANNEL_NAME);
  return new Promise((resolve) => {
    let taken = false;
    channel.onmessage = (event: MessageEvent<ClaimMessage>) => {
      const m = event.data;
      if (m.type === "claim" && m.from !== TAB_ID && m.id === getSessionId()) {
        channel.postMessage({ type: "taken", id: m.id, from: TAB_ID, to: m.from } satisfies ClaimMessage);
      } else if (m.type === "taken" && m.to === TAB_ID) {
        taken = true;
      }
    };
    channel.postMessage({ type: "claim", id: getSessionId(), from: TAB_ID } satisfies ClaimMessage);
    setTimeout(() => {
      if (taken) {
        memoryId = crypto.randomUUID();
        storeId(memoryId);
      }
      resolve();
    }, CLAIM_WAIT_MS);
  });
}

let socket: Socket | null = null;

/** The shared socket for this tab. Connects lazily, once. */
export function getSocket(): Socket {
  if (socket) return socket;

  const created = io(BASE_URL);
  socket = created;
  const claimed = claimSession();
  // The first connect of a page load is "fresh": anything the backend sent the previous page is lost.
  // Later connects are network reconnects of the same page, which still holds its work.
  let fresh = true;
  created.on("connect", () => {
    const isFresh = fresh;
    fresh = false;
    void claimed.then(() => created.emit("register-frontend", { sessionId: getSessionId(), fresh: isFresh }));
  });
  return created;
}
