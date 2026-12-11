import type {
  PendingThreadRequests,
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import { RuntimeRequestId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  clipPreview,
  lastAssistantReply,
  needsYouPreviewText,
} from "./SidebarNeedsYouPreview.logic";

function approval(id: string, createdAt: string, detail?: string): ThreadPendingApproval {
  return {
    requestId: RuntimeRequestId.make(id),
    requestKind: "command",
    createdAt,
    ...(detail === undefined ? {} : { detail }),
    responseCapability: "live",
  };
}

function question(id: string, createdAt: string, text: string): ThreadPendingUserInput {
  return {
    requestId: RuntimeRequestId.make(id),
    createdAt,
    questions: [{ id: "q", header: "Pick", question: text, options: [], multiSelect: false }],
    responseCapability: "live",
    dismissible: false,
  };
}

function pending(input: Partial<PendingThreadRequests>): PendingThreadRequests {
  return { approvals: [], userInputs: [], ...input };
}

const reply = (text: string) => ({ item: { type: "assistant_message", text } });

describe("needsYouPreviewText", () => {
  it("shows the oldest approval's command before anything else", () => {
    expect(
      needsYouPreviewText({
        pending: pending({
          approvals: [
            approval("new", "2026-03-10T10:05:00.000Z", "rm -rf dist"),
            approval("old", "2026-03-10T10:00:00.000Z", "bun install"),
          ],
          userInputs: [question("q", "2026-03-10T09:00:00.000Z", "Which port?")],
        }),
        lastReply: "Done.",
        runError: "boom",
      }),
    ).toBe("bun install");
  });

  it("names the request kind when the approval carries no text", () => {
    expect(
      needsYouPreviewText({
        pending: pending({ approvals: [approval("a", "2026-03-10T10:00:00.000Z")] }),
        lastReply: null,
        runError: null,
      }),
    ).toBe("command");
  });

  it("shows the oldest question when nothing asks for approval", () => {
    expect(
      needsYouPreviewText({
        pending: pending({
          userInputs: [
            question("b", "2026-03-10T10:05:00.000Z", "Ship it?"),
            question("a", "2026-03-10T10:00:00.000Z", "Which port should the dev server use?"),
          ],
        }),
        lastReply: "Done.",
        runError: null,
      }),
    ).toBe("Which port should the dev server use?");
  });

  it("shows the run's error before its last reply", () => {
    expect(
      needsYouPreviewText({
        pending: pending({}),
        lastReply: "Working on it",
        runError: "Out of credits",
      }),
    ).toBe("Out of credits");
  });

  it("reads a markdown reply as text, and keeps an approval's command as written", () => {
    expect(
      needsYouPreviewText({
        pending: pending({}),
        lastReply: "## Done\n- I added `clamp` to **the hero**, see [PR 12](https://x.y/12).",
        runError: null,
      }),
    ).toBe("Done I added clamp to the hero, see PR 12.");
    expect(
      needsYouPreviewText({
        pending: pending({
          approvals: [approval("a", "2026-03-10T10:00:00.000Z", "rm `ls *.log`")],
        }),
        lastReply: null,
        runError: null,
      }),
    ).toBe("rm `ls *.log`");
  });

  it("falls back to the last reply, and to nothing before the detail loads", () => {
    expect(
      needsYouPreviewText({ pending: pending({}), lastReply: "Merged the PR.", runError: null }),
    ).toBe("Merged the PR.");
    expect(needsYouPreviewText({ pending: null, lastReply: null, runError: null })).toBeNull();
  });
});

describe("clipPreview", () => {
  it("keeps one line and cuts long text on a word with an ellipsis", () => {
    expect(clipPreview("Fixed the\n\n  build.")).toBe("Fixed the build.");
    const clipped = clipPreview(`${"word ".repeat(40)}end`);
    expect(clipped.length).toBeLessThanOrEqual(121);
    expect(clipped.endsWith("word…")).toBe(true);
  });
});

describe("lastAssistantReply", () => {
  it("reads the newest assistant message that has text", () => {
    expect(
      lastAssistantReply([
        reply("first"),
        { item: { type: "user_message", text: "thanks" } },
        reply("second"),
        reply("  "),
      ]),
    ).toBe("second");
    expect(lastAssistantReply([{ item: { type: "user_message", text: "hi" } }])).toBeNull();
  });
});
