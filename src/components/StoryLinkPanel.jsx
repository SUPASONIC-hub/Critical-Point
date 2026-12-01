import { ChevronRight } from "lucide-react";
import sideCaseCopy from "../copy/sideCase.js";
import { fill } from "../locale.js";
import { requestSideCase, storyLinkAfter } from "../sideCases.js";

/**
 * 2026-12-01 (「번외로 두지 말고 전체 이야기에 넣어줘」, plan Q2 (1)): on the
 * report of a case a story between cases follows (사건 17 → 사건 17-1), the
 * door to the next case leads into that story instead. The panel is the next
 * case's own (`next-case-panel`, the same button and key N, see
 * useRuntimeChoiceShortcuts): the story's label and title, the line that
 * sews it to the case just closed (`sideCase.links.<id>.before`), and a
 * button that leaves for the start screen, which opens it as it mounts
 * (sideCases.requestSideCase). The season stays where it is, on this report,
 * until the story's ending leads on to the next case
 * (screens/SideCaseScreen.jsx). Until 12-01 this was a 「번외 사건이
 * 열렸습니다」 line under the next case.
 */
export function StoryLinkPanel({ caseId, setStarted, shortcut = null, keyHint = null, children = null }) {
  // The story after `caseId` still to be played (sideCases.storyLinkAfter); without one, the next case's own panel (`children`).
  const link = storyLinkAfter(caseId);
  if (!link) return children;
  const words = sideCaseCopy;
  return (
    <section className="next-case-panel" data-testid="story-link" data-story-link={link.id}>
      <div>
        <span>{fill(words.eyebrow, { label: link.label })}</span>
        <h2>{link.title}</h2>
        <p className="next-case-hook">{words.links[link.id]?.before}</p>
      </div>
      <button
        type="button"
        data-testid="next-case-button"
        aria-keyshortcuts={shortcut ?? undefined}
        onClick={() => {
          requestSideCase(link.id);
          setStarted(false);
        }}
      >
        <ChevronRight size={18} />
        {keyHint}
        {link.resumable ? words.resume : words.open}
      </button>
    </section>
  );
}
