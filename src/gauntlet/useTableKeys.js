import { useEffect, useLayoutEffect, useRef } from "react";

import { REFRAME_CARD_ID } from "./gauntletEngine.js";
import { getAccessibility, useShortcutHints } from "../state/accessibilitySettings.js";

const isTextField = (target) =>
  target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable='true']");

// A focused button inside a dialog answers Space and Enter itself. Taking
// those keys from it made the draft's relic buttons, and any control on the
// briefing page, unreachable from the keyboard. A folded note's summary is
// such a control too.
const isDialogButton = (target, selector) => target instanceof HTMLElement && target.matches(`${selector} button, ${selector} summary`);

// Anything that answers Space or Enter on its own once it has focus.
const isControl = (target) => target instanceof HTMLElement && Boolean(target.closest("button, summary, a[href], [role='button']"));

// The 확정 button, which on a closing scene answers a held Enter or Space.
const isCashButton = (target) => target instanceof HTMLElement && Boolean(target.closest(".gx-cash"));

function cardIdForKey(key, cards, reframeChoice) {
  const index = Number(key) - 1;
  if (!Number.isInteger(index) || index < 0) return null;
  if (cards[index]) return cards[index].id;
  return index === cards.length && reframeChoice ? REFRAME_CARD_ID : null;
}

/**
 * The letter a key stands for, read off where the key is rather than what it
 * types. `event.key` follows the layout: with a Hangul layout on, W, E and Q
 * arrive as ㅈ, ㄷ and ㅂ, and push, lock and stance did nothing for a player
 * typing in the language the game is written in. `event.code` is the key
 * itself. A keyboard that reports no code falls back to the character.
 */
function letterOf(event) {
  const code = String(event.code ?? "");
  return /^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : String(event.key ?? "").toLowerCase();
}

/**
 * The table's keys: 1-9 stake a card, Space or W pushes, E locks focus, Q
 * cycles the stance, R scouts the wall (SCOUT, once a window), I asks the
 * table's voice for where the hand stands (지금 상황 듣기, E3), Enter cashes.
 * On the draft, 1-3 take a relic and Escape moves to the pass button (Enter
 * there passes); with the slots full, 1-9
 * then put down a carried relic and Escape goes back to the offer; on the
 * briefing page, Space, Enter, W or a card key opens the table.
 *
 * E, Q and R are the table's only while the case has LOCK, the stances and
 * SCOUT on (`tableUnlocks`): the stage hands over no `focus`,
 * `cycleFocusMode` or `scout` before then, and the key is left alone like any
 * letter the table has no use for.
 *
 * A modified key is never the table's: Ctrl/Cmd+R, Ctrl+P and Alt+number are
 * the browser's. Bare Shift used to lock focus too, which meant Shift+P --
 * save and leave -- first fired a lock, and a lock is paid for in clock.
 *
 * Space and Enter belong to whatever the keyboard walked to. The table used to
 * take them from every focused control: a player who tabbed to 저장, the music
 * toggle or a card and pressed Space pushed instead -- which can bust -- and
 * Enter cashed the staked card, so a card could not be staked with Tab at all.
 * When focus got where it is by Tab, the control answers and the table stays
 * out of it. When a pointer left it there -- a card was clicked, and the hand
 * is back on the keys -- Space still pushes and Enter still cashes.
 * `:focus-visible` cannot tell the two apart: Chromium turns it on for a
 * pointer-focused button at the first key press, so the walk is tracked here.
 *
 * A held key repeats, and a repeat is not a second press -- but it is still
 * the table's key. The handler used to leave a repeat alone before it had
 * claimed it, so the repeat went on to whatever held focus as a key of its own:
 * with the pointer's focus left on 밀어붙인다, holding Space pushed once from
 * here and once more from the button when the key came up, and a second push
 * can be the wall. A repeat of a key the table would have taken is claimed and
 * does nothing.
 *
 * On the scene that closes a case the stage hands over `cashHold`, and Enter
 * (or Space on the focused 확정) starts a hold instead of cashing: the key-up
 * ends it, and a hold that filled has already cashed. A repeat is still
 * nothing, so a held key is one press however long it is held.
 *
 * The handler is installed once and reads the stage's current actions through
 * a ref, so it never sees a stale window.
 *
 * Returns what the table's controls may say about these keys (see
 * `useShortcutHints`): with the single-key shortcuts off, the digits and
 * letters are neither announced nor drawn, and where there is no mouse or
 * trackpad no key is drawn at all. The handler below asks neither question
 * of the pointer: a key that arrives is taken.
 */
export function useTableKeys(actions) {
  const hints = useShortcutHints();
  const actionsRef = useRef(actions);
  useLayoutEffect(() => {
    actionsRef.current = actions;
  });

  useEffect(() => {
    const listeners = tableKeyListeners(actionsRef);
    for (const [type, listener, capture] of listeners) globalThis.addEventListener(type, listener, capture);
    return () => {
      for (const [type, listener, capture] of listeners) globalThis.removeEventListener(type, listener, capture);
    };
  }, []);

  return hints;
}

/**
 * The window listeners `useTableKeys` installs, reading the stage's current
 * actions through `actionsRef`: `[type, listener, capture]` each. Exported
 * for the unit tests.
 */
export function tableKeyListeners(actionsRef) {
  let walked = false;
  const onPointer = () => {
    walked = false;
  };
  // The key a held 확정 began on: only its key-up ends the hold, and a
  // window left mid-hold drops it rather than letting it fill unseen.
  let heldKey = null;
  const onKey = (event) => {
    if (event.key === "Tab") walked = true;
    if (handleTableKey(event, actionsRef.current, walked) === "hold") heldKey = event.key;
  };
  const onKeyUp = (event) => {
    heldKey = endHeldKey(event, actionsRef.current, heldKey);
  };
  const onBlur = () => {
    heldKey = endHeldKey(null, actionsRef.current, heldKey);
  };
  return [
    ["keydown", onKey],
    ["keyup", onKeyUp],
    ["blur", onBlur],
    ["pointerdown", onPointer, true],
  ];
}

/**
 * The end of a held 확정's key: `event` is a key-up, or null when the window
 * lost focus mid-hold. Only the key-up of the key the hold began on releases
 * it (and keeps its click from being a second press); a lost window cancels it
 * rather than letting it fill unseen. Returns the key still held. Exported for
 * the unit tests.
 */
export function endHeldKey(event, current, heldKey) {
  if (!event) {
    current.cashHold?.cancel();
    return null;
  }
  if (event.key !== heldKey) return heldKey;
  if (current.cashHold?.release()) event.preventDefault();
  return null;
}

/**
 * How long after the draft comes up Escape, R and B are not yet its. The
 * reveal before it closes on Escape, and a player mashing Escape through the
 * reveal passed on the draft with the second press -- the relic gone unseen --
 * and R or B spent the KD은행 계좌 the same way (PC audit 11-30).
 */
export const DRAFT_SETTLE_MS = 400;

/** The draft's pass button, which Escape walks to rather than pressing. */
const focusDraftPass = () => globalThis.document?.querySelector?.("[data-testid='relic-skip']")?.focus?.();

/**
 * One keydown against the table as it stands. `current` is the stage's
 * actions and state; `walked` is whether focus got where it is by Tab.
 * Exported for the unit tests, which press keys no browser has to be open for.
 * Returns "hold" when the key began a held 확정, so its key-up can end it.
 */
export function handleTableKey(event, current, walked = false) {
  if (event.defaultPrevented) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (isTextField(event.target)) return;
  // The reveal, and the comfort settings, whose backdrop has the same class.
  if (document.querySelector(".decision-reveal-backdrop")) return;
  const key = event.key;
  // Single-character keys off (the comfort setting, WCAG 2.1.4): a letter,
  // a digit or a jamo does nothing. Space, Enter and Escape are not
  // character keys and stay.
  if (!getAccessibility().letterKeys && key.length === 1 && key !== " ") return;
  const letter = letterOf(event);
  const activation = key === " " || key === "Enter";
  // The key is the table's: the page does not get it, and the action runs
  // once however long the key is held.
  const take = (action) => {
    event.preventDefault();
    if (!event.repeat) action();
  };

  if (current.draftOpen) {
    // Just up: a press still meant for the screen before it is nobody's --
    // Escape, R and B, and Space or Enter on the first relic the draft
    // focused (Enter mashed through the report took it).
    const openedAt = current.draftOpenedAt?.current ?? 0;
    const settling = openedAt > 0 && globalThis.performance.now() - openedAt < DRAFT_SETTLE_MS;
    if (settling && (activation || key === "Escape" || letter === "r" || letter === "b")) return void event.preventDefault();
    // The draft is the decision on screen: nothing reaches the table behind it.
    if (activation && isDialogButton(event.target, ".gx-draft")) return;
    // The swap step: 1-9 put down the relic in that slot, Escape goes back to the offer.
    if (current.swapFor) {
      const drop = current.relics?.[Number(key) - 1];
      if (key === "Escape") take(() => current.cancelSwap());
      else if (drop) take(() => current.pickRelic(current.swapFor, drop));
      else if (activation) event.preventDefault();
      return;
    }
    // C9: R rerolls the three, B buys one more (each once, out of the KD은행 계좌; a buy that is off pays nothing).
    if ((letter === "r" || letter === "b") && current.spendAtDraft) return take(() => current.spendAtDraft(letter === "r" ? "reroll" : "extra"));
    // Escape walks to the pass button and leaves the pass to Enter on it:
    // passing gives the relics up, and one key should not do that unseen.
    if (key === "Escape") return take(focusDraftPass);
    const pick = current.relicOffer[Number(key) - 1];
    if (pick) take(() => current.pickRelic(pick));
    else if (activation) event.preventDefault();
    return;
  }

  // The briefing opens the table on the key that pushes -- whatever the
  // player's hand is already resting on -- and a card key opens it with
  // that card staked.
  if (current.briefingOpen) {
    if (activation && isDialogButton(event.target, ".gx-comic")) return;
    const cardId = cardIdForKey(key, current.cards, current.reframeChoice);
    if (activation || letter === "w" || cardId) take(() => current.openTable(cardId));
    return;
  }

  if (!current.tableOpen) return;
  // A closing scene's 확정 is held (`useHoldConfirm`): Enter starts the hold
  // wherever the table would have cashed on it, and Space does on the button
  // itself once the keyboard has walked there (a pointer's focus left on it
  // still pushes). The key-up that ends it is `useTableKeys`'s.
  if (current.cashHold && activation) {
    const holds = isCashButton(event.target) ? walked || key === "Enter" : key === "Enter" && !(walked && isControl(event.target));
    if (holds) {
      take(() => current.cashHold.press());
      return "hold";
    }
  }
  if (activation && walked && isControl(event.target)) return;
  if (letter === "e" && current.focus) take(() => current.focus(event));
  else if (letter === "q" && current.cycleFocusMode) take(() => current.cycleFocusMode());
  else if (letter === "r" && current.scout) take(() => current.scout());
  // 지금 상황 듣기 (E3): one line at the front of the voice's queue. The heart's button asks the same.
  else if (letter === "i" && current.status) take(() => current.status());
  // 안전선까지 (C-5): the pushes no wall can stop, as one press.
  else if (letter === "s" && current.safe) take(() => current.safe());
  else if (key === " " || letter === "w") take(() => current.push(event));
  else if (key === "Enter") take(() => current.cash());
  else {
    const cardId = cardIdForKey(key, current.cards, current.reframeChoice);
    if (cardId) take(() => current.select(cardId));
  }
}
