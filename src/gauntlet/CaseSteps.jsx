import { useState } from "react";
import { fill } from "../locale.js";
import tableCopy from "../copy/table.js";
import { readCaseSteps, readStepsOption } from "./caseSteps.js";
import { SIGN_CHIPS } from "./nextTableRules.js";

/**
 * 11-e (caseSteps.js): 「이 사건 판 3/8」 and the 결재 판 on the table. Display
 * only. `steps` is `readCaseSteps`'s `{ at, of, sign }`; `staked` is whether
 * the board was dealt as the 결재 판 under the rules that make it 1.5 times
 * thicker (`getBoardMark` says "sign"), so the stake is named only where it is.
 * Temporary `option` (`readStepsOption`): which of the three designs.
 */
const say = () => tableCopy.stage;

const stepText = (steps) => fill(say().caseStep, steps);
const stakeText = () => fill(say().signStake, { chips: SIGN_CHIPS });

/** 1안·3안: the step, a line under the pot's label (no row more on a phone); 1안 names the 결재 판's stake in it. */
export function StepLine({ steps, staked, option }) {
  if (!steps || (option !== 1 && option !== 3)) return null;
  const stake = option === 1 && steps.sign && staked;
  return (
    <span className={`gx-step-line${stake ? " is-sign" : ""}`} data-testid="case-step" data-at={steps.at} data-of={steps.of} aria-label={fill(say().caseStepLabel, steps)}>
      {stake ? fill(say().caseStepSign, { ...steps, chips: SIGN_CHIPS }) : stepText(steps)}
    </span>
  );
}

/** 2안: a box for each table of the case over the HUD, the played ones filled, the 결재 판's box stamped. */
export function StepBoxes({ steps, option }) {
  if (!steps || option !== 2 || steps.sign) return null;
  const boxes = Array.from({ length: steps.of }, (_, index) => index + 1);
  return (
    <div className="gx-step-boxes" data-testid="case-step" data-at={steps.at} data-of={steps.of} aria-label={fill(say().caseStepLabel, steps)} role="img">
      <span aria-hidden="true">{stepText(steps)}</span>
      <ol aria-hidden="true">
        {boxes.map((box) => (
          <li key={box} className={box < steps.at ? "is-done" : box === steps.at ? "is-now" : box === steps.of ? "is-sign" : undefined}>
            {box === steps.of ? say().stepSign : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 2안·3안: on the 결재 판, a band over the HUD: the hand that closes the case, and its stake. */
export function SignBand({ steps, staked, option }) {
  if (!steps?.sign || (option !== 2 && option !== 3)) return null;
  return (
    <p className="gx-sign-band" data-testid="sign-band">
      <b>{say().markSign}</b>
      <span>{say().signCloses}</span>
      {staked && <span>{stakeText()}</span>}
      {option === 2 && <span className="gx-sign-band-step">{fill("{at}/{of}", steps)}</span>}
    </p>
  );
}

/**
 * The stage's one call: the table's place, read once as it is dealt (the
 * settle moves the run under a verdict still up), the temporary option, and
 * whether the board was dealt as the 결재 판 (`mark`, `getBoardMark`).
 */
export function useCaseSteps(run, scene, mark) {
  const [steps] = useState(() => readCaseSteps({ run, node: scene.node, nodeId: scene.nodeId }));
  const [option] = useState(() => readStepsOption());
  return { steps, option, staked: mark === "sign" };
}

/** What goes over the HUD: 2안's boxes, 2안·3안's band. */
export function OverHud(props) {
  return <><StepBoxes {...props} /><SignBand {...props} /></>;
}

/** The pot's label (`children`), with 1안·3안's step under it; 1안 fills the 결재 판's label. */
export function PotHead({ steps, option, staked, children }) {
  if (!steps || (option !== 1 && option !== 3)) return children;
  return (
    <span className={`gx-pot-head${option === 1 && steps.sign && staked ? " is-filled" : ""}`}>
      {children}
      <StepLine steps={steps} staked={staked} option={option} />
    </span>
  );
}
