import tableCopy from "../copy/table.js";

const { keys: keyWords } = tableCopy;

/**
 * The key line over the hand on a desk (`.gx-hand-head small`). A key's piece
 * ends on its separator, so the whole line is cut into the text it always
 * was. A touch screen wide enough to show the line has no key to name, and
 * gets none (`drawn`). The read-out (I), the safe pushes (S, while their
 * button is up) and save and leave (Shift+P) are named too, and a held 확정
 * says so: Enter is held 0.6s there (holdConfirm.js; PC audit 11-30).
 */
export function HandKeyLine({ letterKeys, drawn, handSize, lockOn, stanceOn, scoutOn, statusOn, safeOn, holdsCash }) {
  const commitKey = holdsCash ? <><kbd>Enter</kbd>({keyWords.held})</> : <kbd>Enter</kbd>;
  if (letterKeys) {
    return (
      <small>
        <kbd>1</kbd>–<kbd>{handSize}</kbd> {keyWords.stake} · <kbd>Space</kbd>/<kbd>W</kbd> {keyWords.push} · {lockOn && <><kbd>E</kbd> LOCK · </>}
        {stanceOn && <><kbd>Q</kbd> {keyWords.stance} · </>}{scoutOn && <><kbd>R</kbd> {keyWords.scout} · </>}
        {statusOn && <><kbd>I</kbd> {keyWords.status} · </>}{safeOn && <><kbd>S</kbd> {keyWords.safe} · </>}
        {commitKey} {keyWords.commit} · <kbd>P</kbd> {keyWords.save} · <kbd>Shift</kbd>+<kbd>P</kbd> {keyWords.leave}
      </small>
    );
  }
  return <small>{drawn && <><kbd>Space</kbd> {keyWords.push} · {commitKey} {keyWords.commit}</>}</small>;
}
