import * as Schema from "effect/Schema";

import { IsoDateTime, TrimmedNonEmptyString } from "./baseSchemas.ts";

/** Pins ride on the thread shell every client syncs, so a thread holds only this many. */
export const THREAD_PINS_MAX = 20;
export const THREAD_PIN_TEXT_MAX_LENGTH = 200;
export const THREAD_PIN_COMMENT_MAX_LENGTH = 500;

export const ThreadPinId = TrimmedNonEmptyString.check(Schema.isMaxLength(64)).pipe(
  Schema.brand("ThreadPinId"),
);
export type ThreadPinId = typeof ThreadPinId.Type;

/** What the agent pins. */
export const ThreadAgentPinKind = Schema.Literals(["info", "action", "needs-you"]);
export type ThreadAgentPinKind = typeof ThreadAgentPinKind.Type;

/** `note` is the only kind a user pins, so it also says who made the pin. */
export const ThreadPinKind = Schema.Literals([...ThreadAgentPinKind.literals, "note"]);
export type ThreadPinKind = typeof ThreadPinKind.Type;

export const ThreadPinStatus = Schema.Literals(["open", "done", "declined"]);
export type ThreadPinStatus = typeof ThreadPinStatus.Type;

export const ThreadPinText = TrimmedNonEmptyString.check(
  Schema.isMaxLength(THREAD_PIN_TEXT_MAX_LENGTH),
);
export const ThreadPinComment = TrimmedNonEmptyString.check(
  Schema.isMaxLength(THREAD_PIN_COMMENT_MAX_LENGTH),
);

/** One item the agent or the user pinned to a thread for the other not to miss. */
export const ThreadPin = Schema.Struct({
  id: ThreadPinId,
  text: ThreadPinText,
  kind: ThreadPinKind,
  status: ThreadPinStatus,
  comment: Schema.optional(ThreadPinComment),
  createdAt: IsoDateTime,
});
export type ThreadPin = typeof ThreadPin.Type;
