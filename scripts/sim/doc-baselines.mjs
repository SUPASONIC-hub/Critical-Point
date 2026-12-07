/**
 * 게임성 18차 18-f (12-04 후보 1안, 12-07): the five baselines the gameplay
 * notes hold a rule change to (「기준선(문서 목표)」), as a table at the end of
 * check-endings.mjs. A warning only: CI asserts Q7 at 40 points, G40 at 75%
 * and an ending floor of 1%, and the notes' other numbers were read by hand
 * off whichever line a note happened to quote (17차-측정 6절). Nothing here
 * plays, draws or asserts, and no exit code moves.
 *
 * The notes read the collapse share, the least ending and G40 off the paired
 * population (`PAIR_RUN=1`, a seed a season); a run on one stream prints them
 * too, and the table says which it was, since one rule moving one draw there
 * moves every later season's sample (#833: collapse 22.8 -> 24.0% on one
 * stream, 21.2 -> 20.5% paired).
 */

/** The notes' targets: points, percent, percent, percent, and a band of percent. */
export const DOC_BASELINES = Object.freeze({ pairGap: 40, endingFloor: 5, lastAnswer: 75, listening: 0, collapse: Object.freeze([18, 22]) });

/** The hands whose paired heartbeat side the notes hold at no collapse: every archetype but the two that spend people for money. */
export const isKeepingHand = (name) => name !== "money" && name !== "spend-people";

const EPSILON = 1e-9;
const one = (value) => Number(value).toFixed(1);
const known = (value) => typeof value === "number" && Number.isFinite(value);

/**
 * The five rows, `{ id, label, target, measured, basis, pass }`; `pass` is
 * null (and `measured` "측정 없음") for a number the run did not measure.
 *
 * @param {object} [input]
 * @param {number} [input.pairGap] Q7: the money hand's collapse blind less on the heartbeat, in points (always paired).
 * @param {number} [input.pairSeasons] The seasons a hand Q7 played.
 * @param {Array<{ id: string, percent: number }>} [input.endings] Every ending's share of the population, percent (the collapse among them).
 * @param {number} [input.lastAnswer] G40: the share of standing seasons whose ending moves with the last answer, percent.
 * @param {Array<{ name: string, percent: number }>} [input.listening] The collapse of each keeping hand on the heartbeat side of the board pairs, percent.
 * @param {number} [input.boardPairs] The slots the board pairs played.
 * @param {number} [input.seasons] The population's seasons.
 * @param {boolean} [input.paired] Whether the population played a seed a season (`PAIR_RUN=1`).
 */
export function readDocBaselines({ pairGap, pairSeasons, endings = [], lastAnswer, listening = [], boardPairs, seasons, paired = false } = {}) {
  const population = paired ? `짝 ${seasons}시즌(시즌마다 제 시드)` : `${seasons}시즌 한 흐름(짝 아님 -- 문서 값은 PAIR_RUN=1 줄)`;
  const shares = endings.filter((ending) => known(ending?.percent));
  const least = shares.reduce((low, ending) => (!low || ending.percent < low.percent ? ending : low), null);
  const collapse = shares.find((ending) => ending.id === "collapse");
  const hands = listening.filter((hand) => known(hand?.percent));
  const worst = hands.reduce((high, hand) => (!high || hand.percent > high.percent ? hand : high), null);
  const [low, high] = DOC_BASELINES.collapse;
  const row = (id, label, target, value, measured, basis, pass) => ({ id, label, target, measured: value === null ? "측정 없음" : measured, basis, pass: value === null ? null : pass });
  return [
    row("pairGap", "Q7 money 짝(눈 감음 - 들음)", `>= ${DOC_BASELINES.pairGap}p`, known(pairGap) ? pairGap : null, `${Number(Number(pairGap).toFixed(2))}p`, `짝 ${pairSeasons}시즌`, pairGap + EPSILON >= DOC_BASELINES.pairGap),
    row("endingFloor", `결말 ${shares.length}개 최저`, `>= ${DOC_BASELINES.endingFloor}%`, least, `${one(least?.percent)}% (${least?.id})`, population, least?.percent + EPSILON >= DOC_BASELINES.endingFloor),
    row("lastAnswer", "G40 마지막 답", `>= ${DOC_BASELINES.lastAnswer}%`, known(lastAnswer) ? lastAnswer : null, `${one(lastAnswer)}%`, population, lastAnswer + EPSILON >= DOC_BASELINES.lastAnswer),
    row("listening", "듣는 손 붕괴", `${DOC_BASELINES.listening}%`, worst, `${one(worst?.percent)}%${worst?.percent > 0 ? ` (${worst.name})` : ` (${hands.map((hand) => hand.name).join("·")})`}`, `짝 ${boardPairs}자리, 심박 쪽`, worst?.percent <= DOC_BASELINES.listening + EPSILON),
    row("collapse", "붕괴", `${low}~${high}%`, collapse ?? null, `${one(collapse?.percent)}%`, population, collapse?.percent + EPSILON >= low && collapse?.percent - EPSILON <= high),
  ];
}

const VERDICTS = new Map([[true, "통과"], [false, "미달"], [null, "-"]]);

/** The table's lines: a heading, the rows as a markdown table, and one closing line that names what is short. */
export function formatDocBaselines(rows = []) {
  const short = rows.filter((entry) => entry.pass === false);
  const unread = rows.filter((entry) => entry.pass === null);
  return [
    "Document baselines (18-f 문서 기준선, measured; a warning only -- nothing here is asserted):",
    "  | 기준선 | 목표 | 측정 | 읽은 줄 | 판정 |",
    "  |---|---|---|---|---|",
    ...rows.map((entry) => `  | ${entry.label} | ${entry.target} | ${entry.measured} | ${entry.basis} | ${VERDICTS.get(entry.pass)} |`),
    `  문서 기준선 ${rows.length}줄: 통과 ${rows.length - short.length - unread.length}, 미달 ${short.length}${short.length ? ` (${short.map((entry) => entry.label).join(", ")})` : ""}${unread.length ? `, 측정 없음 ${unread.length}` : ""}`,
  ];
}
