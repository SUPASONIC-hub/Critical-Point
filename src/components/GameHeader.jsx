import { FileText, RefreshCcw, Save, Settings2 } from "lucide-react";
import { useShortcutHints } from "../state/accessibilitySettings.js";
import { setComfortDialogOpen } from "./ComfortDialog.jsx";
import { MessageInbox } from "./MessageInbox.jsx";
import headerCopy from "../copy/header.js";

// "사건 {number}": the text on either side of the number, which is drawn bold.
const CASE_NUMBER = headerCopy.caseNumber.split("{number}");

/**
 * Scene identity and the run's two standing numbers.
 *
 * The three session buttons used to be full-width rows above the story -- 250px
 * of save/exit/reset before a phone reader reached the scene. They are icons in
 * one row now, with the label carried by `aria-label` and `title` rather than
 * by a line of type. The decision clock moved out of this bar entirely: it
 * belongs above the choices, where the decision is, and one clock is enough
 * (the table's own, in `src/gauntlet/GauntletStage.jsx`).
 *
 * 편의 설정 is the third of the four, between the two saves and 초기화: the
 * comfort panel the intro has, opened in a dialog that holds the table's
 * clock (ComfortDialog.jsx). The table draws the dialog, with its other
 * pages; this button only asks for it.
 *
 * 받은 메시지 is the first of them (MessageInbox.jsx): the messenger lines and
 * mail the table's edge notice brought, listed after the bubble has gone.
 */
export function GameHeader({
  node,
  sceneTitleRef,
  onSave,
  onSaveAndExit,
  onReset,
  caseLabel,
  caseNumber,
  caseTotal,
  progress,
}) {
  // With the single-key shortcuts off (the comfort setting), P is not one.
  const { keys } = useShortcutHints();
  return (
    <header className="game-header">
      <div>
        <span className="case-chip">{node.phase}</span>
        <h1 ref={sceneTitleRef} tabIndex={-1}>{node.title}</h1>
      </div>
      <div className="top-actions compact-actions">
        <MessageInbox />
        <button type="button" className="ghost" onClick={onSave} aria-keyshortcuts={keys("P")} aria-label={headerCopy.save} title={headerCopy.save}>
          <Save size={16} />
        </button>
        <button
          type="button"
          className="ghost"
          onClick={onSaveAndExit}
          aria-keyshortcuts={keys("Shift+P")}
          aria-label={headerCopy.saveAndExit}
          title={headerCopy.saveAndExit}
        >
          <FileText size={16} />
        </button>
        <button type="button" className="ghost" onClick={() => setComfortDialogOpen(true)} aria-haspopup="dialog" aria-label={headerCopy.comfort} title={headerCopy.comfort} data-testid="open-comfort-settings">
          <Settings2 size={16} />
        </button>
        <button type="button" className="ghost header-reset" onClick={onReset} aria-label={headerCopy.reset} title={headerCopy.reset}>
          <RefreshCcw size={16} />
        </button>
      </div>
      {/* Layer 1 keeps exactly two standing numbers: which case, and how far in. */}
      <div className="status-bar" role="group" aria-label={headerCopy.statusLabel}>
        <span>
          <span className="status-case">{caseLabel ? <b>{caseLabel}</b> : <>{CASE_NUMBER[0]}<b>{caseNumber}</b>{CASE_NUMBER[1]}</>}</span>
          <i aria-hidden="true"> · </i>
          <span className="status-count">{caseNumber}/{caseTotal}</span>
        </span>
        <div
          className="status-bar-progress"
          role="progressbar"
          aria-label={headerCopy.progressLabel}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={progress}
        >
          <div style={{ width: `${progress}%` }} />
        </div>
      </div>
    </header>
  );
}
