import type { PendingThreadRequests } from "@t3tools/client-runtime/state/thread-requests";

import { derivePendingApprovals, derivePendingUserInputs } from "../../session-logic";

/** About two sidebar lines' worth; CSS truncates the rest to one line. */
export const NEEDS_YOU_PREVIEW_LENGTH = 120;

type PreviewTurnItem = { readonly item: { readonly type: string; readonly text?: string } };

/** The text of the newest assistant message the thread shows, or null when it has none. */
export function lastAssistantReply(items: ReadonlyArray<PreviewTurnItem>): string | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const { item } = items[index]!;
    if (item.type === "assistant_message" && item.text?.trim()) return item.text;
  }
  return null;
}

/** A markdown reply as it reads: no heading or list marks, emphasis, code ticks or link targets. */
export function markdownAsText(markdown: string): string {
  return markdown
    .replace(/^\s{0,3}(?:#{1,6}|[-*+]|\d+[.)]|>)\s+/gm, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "");
}

/** One line of at most `length` characters: whitespace collapsed, cut on a word with an ellipsis. */
export function clipPreview(text: string, length = NEEDS_YOU_PREVIEW_LENGTH): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= length) return line;
  const cut = line.slice(0, length);
  const wordEnd = cut.lastIndexOf(" ");
  return `${(wordEnd > length / 2 ? cut.slice(0, wordEnd) : cut).trimEnd()}…`;
}

/**
 * Why the thread waits on the user, in their order of urgency: the approval it asks for, the
 * question it asks, the error that stopped its run, else the start of its last reply. Null while
 * its detail has not loaded and the shell holds no error either.
 */
export function needsYouPreviewText(input: {
  readonly pending: PendingThreadRequests | null;
  readonly lastReply: string | null;
  readonly runError: string | null;
}): string | null {
  // The oldest request first, as the chat shows them, with the text its approval card leads with.
  const approval = derivePendingApprovals(input.pending?.approvals ?? [])[0];
  if (approval) return clipPreview(approval.detail || approval.reason || approval.requestKind);
  const question = derivePendingUserInputs(input.pending?.userInputs ?? [])[0]?.questions[0];
  if (question) return clipPreview(question.question);
  const text =
    input.runError ?? (input.lastReply === null ? null : markdownAsText(input.lastReply));
  return text?.trim() ? clipPreview(text) : null;
}
