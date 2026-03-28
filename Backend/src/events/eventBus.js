import { EventEmitter } from "events";

/** Central pub/sub for SSE. `streamUserId` scopes user-specific events; omit for global (e.g. market ticks). */
export const bus = new EventEmitter();
bus.setMaxListeners(200);

export function emitStream(type, payload, streamUserId) {
  bus.emit("stream", {
    type,
    payload,
    ts: Date.now(),
    streamUserId: streamUserId ?? null,
  });
}
