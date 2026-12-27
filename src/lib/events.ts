import { EventEmitter } from "node:events";
// One process. Messages only request an authorized reload.
const shared = globalThis as typeof globalThis & {
  devScaleEvents?: EventEmitter;
};
export const events = (shared.devScaleEvents ??= new EventEmitter());
export function signal(channel: string, kind = "reload") {
  events.emit(channel, kind);
}
