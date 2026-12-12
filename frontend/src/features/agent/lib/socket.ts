// The socket connection to the backend harness: session id, connect,
// register-frontend. Event handling lives in `engine.ts`; this module is
// only the transport.

import { io, type Socket } from "socket.io-client";
import { BASE_URL } from "../../../api";

const SESSION_STORAGE_KEY = "whiteboard-agent-session-id";

/** Per-tab session id: generated once per tab, not per socket connection, so a run survives a reconnect. */
export function getSessionId(): string {
  let id: string | null = null;
  try {
    id = sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    // Blocked storage: fall back to an in-memory id for this tab.
  }
  if (!id) {
    id = crypto.randomUUID();
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, id);
    } catch {
      // The id still works for this tab's lifetime.
    }
  }
  return id;
}

let socket: Socket | null = null;

/** The shared socket for this tab. Connects lazily, once. */
export function getSocket(): Socket {
  if (socket) return socket;

  const created = io(BASE_URL);
  socket = created;
  // The first connect of a page load is "fresh": anything the backend sent the previous page is lost.
  // Later connects are network reconnects of the same page, which still holds its work.
  let fresh = true;
  created.on("connect", () => {
    created.emit("register-frontend", { sessionId: getSessionId(), fresh });
    fresh = false;
  });
  return created;
}
