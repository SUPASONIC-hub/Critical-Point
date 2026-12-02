import { useState } from "react";
import { fill } from "../locale.js";
import tableCopy from "../copy/table.js";
import { readCaseSteps } from "./caseSteps.js";
import { SIGN_CHIPS } from "./nextTableRules.js";

/**
 * 11-e (caseSteps.js, 1안): 「결재까지 N판」 under the pot's label, and on the
 * 결재 판 the label filled in, with 「판돈 ×1.5 적용됨」 under it. The ×1.5 is
 * already in the chips the pot shows (SIGN_CHIPS scales the board's
 * chipsScale), so the line says it is applied; the ×1.0 beside the chips is
 * the pushes' multiplier, not this. Display only.
 */
const say = () => tableCopy.stage;

/**
 * The stage's one call: the table's place, read once as it is dealt (the
 * settle moves the run under a verdict still up), and whether the board was
 * dealt as the 결재 판 (`mark`, `getBoardMark`) -- under the rules before G6 a
 * case's last table is not one, and its stake is not named.
 */
export function useCaseSteps(scene, mark) {
  const [steps] = useState(() => readCaseSteps({ node: scene.node, nodeId: scene.nodeId }));
  return { steps, staked: mark === "sign" };
}

/** The pot's label (`children`) with the line under it; the 결재 판's label filled in. */
export function PotHead({ steps, staked, children }) {
  if (!steps || (steps.sign && !staked)) return children;
  return (
    <span className={`gx-pot-head${steps.sign ? " is-filled" : ""}`}>
      {children}
      <span className={`gx-step-line${steps.sign ? " is-sign" : ""}`} data-testid="case-step" data-left={steps.left}>
        {steps.sign ? fill(say().signApplied, { chips: SIGN_CHIPS }) : fill(say().toSign, steps)}
      </span>
    </span>
  );
}
