/**
 * What stands behind a modal page, held still while it is up: the reveal and
 * the relic draft said `aria-modal`, but the music pills (z-index 30) and the
 * KD account strip (29) rode over their backdrops (20) and still took clicks,
 * and focus could leave the page -- a click on the pill, then Tab, walked the
 * covered table (PC audit 11-30).
 *
 * `holdBackground(dialog)` makes every element outside the dialog `inert`,
 * level by level from the dialog up to <body>, and returns the function that
 * gives each one back. A live region is left awake (an inert one is not read
 * out): a node that is or holds one is walked into instead of made inert, so
 * only the controls around it go still.
 *
 * Holds stack. A dialog opened over another lifts the lower hold off its own
 * line of ancestors and puts it back when it closes, and only the top hold
 * pulls focus home: a `focusin` outside the top dialog (a node mounted after
 * the hold, which is not inert) is sent back to `home()`. Focus landing in
 * another modal dialog is left where it is.
 */
const LIVE = "[aria-live]:not([aria-live='off']), [role='status'], [role='alert'], [role='log']";
const MODAL = "[aria-modal='true']";

const holds = [];

function holdsLive(node) {
  return Boolean(node.matches?.(LIVE) || node.querySelector?.(LIVE));
}

function stillAround(node, keep, changed) {
  for (const child of Array.from(node.children ?? [])) {
    if (child === keep || child.inert) continue;
    if (!holdsLive(child)) {
      child.inert = true;
      changed.push(child);
    } else if (!child.matches?.(LIVE)) {
      stillAround(child, null, changed);
    }
  }
}

export function holdBackground(dialog, home = () => dialog?.focus?.({ preventScroll: true }), doc = globalThis.document) {
  if (!dialog || !doc?.body) return () => {};
  const hold = { dialog, home, changed: [], lifted: [] };
  for (let node = dialog; node && node !== doc.body; node = node.parentElement) {
    if (node.inert) {
      node.inert = false;
      hold.lifted.push(node);
    }
  }
  for (let node = dialog; node?.parentElement && node !== doc.body; node = node.parentElement) {
    stillAround(node.parentElement, node, hold.changed);
  }
  const onFocusIn = (event) => {
    if (holds.at(-1) !== hold) return;
    const target = event.target;
    if (!target || dialog.contains(target)) return;
    if (target.closest?.(MODAL)) return;
    home();
  };
  doc.addEventListener("focusin", onFocusIn, true);
  holds.push(hold);
  return () => {
    doc.removeEventListener("focusin", onFocusIn, true);
    holds.splice(holds.indexOf(hold), 1);
    for (const node of hold.changed) node.inert = false;
    // Back to inert only where a hold still up had made it so.
    for (const node of hold.lifted) if (holds.some((other) => other.changed.includes(node))) node.inert = true;
  };
}
