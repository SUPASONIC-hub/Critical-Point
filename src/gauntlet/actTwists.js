/**
 * G5 (2026-11-19, 「전부 1」): one table twist for each of acts 3, 5 and 7
 * (B-11's acts, actCardCopy.js), under the next rules (nextTableRules.js `isNextOn`).
 *
 * After the prologue and 사건 01-03 bring in the rules, 사건 01-49 played with
 * the same numbers (the bot banked the same in every case), and N26
 * (caseRules.js) gave four cases a rule of their own. A twist is the same kind
 * of thing for a whole act, told by the act's story:
 *
 * - 3막 「사슬은 반복된다」 (사건 13-18): 합병. The group stages its reform by
 *   merging: every card's chips `MERGER_CHIPS` times, the wall's band
 *   `MERGER_SHIFT` closer. A bigger table and a nearer wall.
 * - 5막 「흩어진 자리」 (사건 25-30): 흩어진 자리. The lab's people are scattered
 *   and every desk's wall stands somewhere else: the band `SCATTER_SPREAD`
 *   wider on both sides, the chips `SCATTER_CHIPS` times.
 * - 7막 「기록의 전쟁」 (사건 37-42): 청문회. The hearing over whose records they
 *   are: the clock `HEARING_CLOCK` of itself (30% shorter), the chips `HEARING_CHIPS` times.
 *
 * Laid over the board the way N26's case rules are (gauntletEngine.js
 * `getTableSchema` via `caseRuleFor`), with the same rule: a case's own rule
 * (사건 14, 16) stands in front of the act's, and a season with a week's rule
 * plays only the week's. Acts 1, 2, 4, 6 and 8 have theirs below (RULES_MARK 6).
 *
 * A leaf module, like caseRules.js: the entries are numbers only; their words
 * are src/copy/weekRules.js `actTwists` (weeklyRules.js `getActTwist`).
 */

// G10·G11a (11-20, 게임성 개선점): 합병 벽 −4 -> −3, 칩 ×1.5 -> ×1.35; 흩어진 자리 칩 ×1.15 -> ×1; 청문회 칩 ×1.25 -> ×1.2
// (막별 심박 손 금고를 막 평균 ±15% 안으로).
export const MERGER_CHIPS = 1.35;
export const MERGER_SHIFT = 3;
export const SCATTER_SPREAD = 4;
export const SCATTER_CHIPS = 1;
export const HEARING_CLOCK = 0.7;
export const HEARING_CHIPS = 1.2;
/**
 * 11-f (RULES_MARK 21, the user's 「1」 of 2026-12-02, Q-I): on a hearing's board
 * each stake tier takes this many seconds off the clock, not STAKE_CLOCK_CUT (5):
 * 7막's BUST came 11.4% from the clock running out, 38% for the hand that
 * listens (11차-측정). The board carries it as `stakeCut` (stakeClock.js).
 */
export const HEARING_STAKE_CUT = 3;
/**
 * G20 (RULES_MARK 8): 합병 pulls only the top of the band, this far; its bottom
 * stays. The band's middle moves as MERGER_SHIFT did, and the hand that pushes
 * blind to 50, who met the band's bottom end, is no longer the first one hit.
 */
export const MERGER_TOP_SHIFT = 6;
/** The way RULES_MARK 8 lays 합병 over a board (gauntletEngine.js `getTableSchema`). */
export const MERGER_EIGHT = Object.freeze({ wallTopShift: -MERGER_TOP_SHIFT, chipsFactor: MERGER_CHIPS });

/** The twist's numbers, in the catalogue's schema terms (weeklyRules.js `weekRuleOverlay`). */
const ACT_TWIST_RULES = Object.freeze({
  merger: Object.freeze({ label: "MERGER", act: 3, schema: Object.freeze({ wallShift: -MERGER_SHIFT, chipsFactor: MERGER_CHIPS }) }),
  scattered: Object.freeze({ label: "SCATTERED", act: 5, schema: Object.freeze({ wallSpread: SCATTER_SPREAD, chipsFactor: SCATTER_CHIPS }) }),
  hearing: Object.freeze({ label: "HEARING", act: 7, schema: Object.freeze({ secondsFactor: HEARING_CLOCK, chipsFactor: HEARING_CHIPS }) }),
});

const span = (from, to, id) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, at) => [`case${from + at}`, id]));

/** The cases each twist is dealt in: the act's six. */
export const ACT_TWIST_CASES = Object.freeze({ ...span(13, 18, "merger"), ...span(25, 30, "scattered"), ...span(37, 42, "hearing") });

/* ---------------------------------------------- acts 1, 2, 4, 6 and 8 */

/**
 * G5's other acts (2026-11-25, RULES_MARK 6; the user's 「전부 1」 of 11-19,
 * cp-archive/메모-20261119/gameplay/G5-나머지-막-설계.md). Unlike 3, 5 and 7,
 * each of these reads something when a board closes, so a board's numbers
 * alone cannot carry it: each names a device (`devices`), and the engine asks
 * `twistHasDevice` for the one it means, the way it asks a week's rule
 * (weeklyRules.js `weekRuleHasDevice`). A twist may move the board's numbers
 * as well (`schema`, laid over the board as the others are).
 *
 * - 1막 「사슬의 시작」 (사건 04-06): 떠넘겨진 손실. The case's first BUST
 *   still leaves 1/`INSURANCE_SHARE` of its stake, and that hand's 사람 피해
 *   rises `PASSED_DOWN_HARM`. A held insurance tool goes first.
 * - 2막 「집념의 값」 (사건 10): 뒤늦은 청구서. HEAT DEBT carries
 *   `LATE_BILL_KEEP` of the heat, not 1/3; a cash under it pays every card's
 *   chips `LATE_BILL_CHIPS` times (11-20, gauntletEngine.js `getPaidChips`).
 * - 4막 「설계자」 (사건 20, 22, 23): 학습된 벽. After a cash at heat X the
 *   next board's band is [X - `TRAINED_BELOW`, X + `TRAINED_ABOVE`] within its
 *   own, at least `TRAINED_MIN_WIDTH` wide and never centred under its own
 *   (11-20 「세 막 다시 맞춤」: 6 / 14 / 12 sent a careful hand down 60%).
 * - 6막 「조사」 (사건 32-35): 진술 고정. The stance the case's first cash
 *   was made in stays to the case's end, and every cash carries it.
 * - 8막 「서명」 (사건 44, 46, 48, 49): 실명 서명. Before the first board the
 *   player signs by name only (chips `SIGN_NAME_CHIPS` times, the band
 *   `SIGN_NAME_WALL` closer) or with conditions (the band `SIGN_TERMS_WALL`
 *   further, chips `SIGN_TERMS_CHIPS` times); not choosing is conditions.
 *
 * Built one at a time: a twist is dealt only once its engine part is in
 * (`ACT_DEVICE_TWISTS_DEALT`), so no briefing promises what the table does not do.
 */

export const PASSED_DOWN_HARM = 3;
// G8 (11-20, 게임성 개선점 Q2 (1)): the debt carries 3/4 of the heat (was 1/2), and the chips under the line ×1.25 (was ×1.2).
export const LATE_BILL_KEEP = 0.75;
export const LATE_BILL_CHIPS = 1.25;
export const TRAINED_BELOW = 10;
export const TRAINED_ABOVE = 18;
export const TRAINED_MIN_WIDTH = 34;
export const SIGN_NAME_CHIPS = 1.25;
export const SIGN_NAME_WALL = 2;
export const SIGN_TERMS_WALL = 3;
export const SIGN_TERMS_CHIPS = 0.9;
/**
 * 12-b (RULES_MARK 24, nextTableRules.js): 8막's valley. The bot never signs
 * by name, so every 8막 case was played with conditions -- the band
 * SIGN_TERMS_WALL (3) further, the chips ×0.9 -- and 8막 went BUST 9.5%
 * against 7막's 12.8% (report:near-miss 12-02). From 24 the band stands
 * `SIGN_TERMS_WALL_TWENTY_FOUR` further -- 0 (the user's Q1 (1) of
 * 2026-12-03, 「0 전부」 of the 600-season run: the band stays, only the chips
 * ×0.9); the chips are as before. A season begun before 24 keeps 3 to its end. Here, not in nextTableRules.js, so
 * weeklyRules.js's chunk does not take that file in.
 */
export const SIGN_TERMS_WALL_TWENTY_FOUR = 0;
/**
 * G16 (RULES_MARK 7, 2026-11-25): 「이름만」's wall is drawn for each case,
 * SIGN_NAME_WALL_LOW to SIGN_NAME_WALL_HIGH closer, and shown before the
 * choice; the season's last signature (`SIGN_LAST_CASE`) is always the
 * highest. One hand gave every one of the four cases the same answer (게임성
 * 개선점 G16), so the choice made once was the choice for the act.
 */
export const SIGN_NAME_WALL_LOW = 1;
export const SIGN_NAME_WALL_HIGH = 3;
export const SIGN_LAST_CASE = "case49";

/** 8막 실명 서명: the two ways to sign, as the board's numbers move (weeklyRules.js `weekRuleOverlay`). Not choosing is `terms`. */
export const SIGN_WAYS = Object.freeze({
  name: Object.freeze({ wallShift: -SIGN_NAME_WALL, chipsFactor: SIGN_NAME_CHIPS }),
  terms: Object.freeze({ wallShift: SIGN_TERMS_WALL, chipsFactor: SIGN_TERMS_CHIPS }),
});

/**
 * 13-e (RULES_MARK 26, the user's 「전부 1」 of 2026-12-03, Q13-5 (1)): the act
 * twists' chips from 6막 on, in a season begun at 26 or later: 진술 고정's
 * board pays x1.05 (it moved no chips before), 청문회's x1.3 in place of
 * HEARING_CHIPS, and 실명 서명's either way x1.1 on top of its own (12-b's
 * walls untouched). The chips follow the twist, as a NEW GAME+ shuffle (G36)
 * moves it.
 */
export const CLIMB_CHIPS = Object.freeze({ onRecord: 1.05, hearing: 1.3, signedByName: 1.1 });

/**
 * 15-c (RULES_MARK 32, the user's Q15c-1 (1) of 2026-12-03): every 8막 board's
 * chips this many times more, over the case's twist (nextTableRules.js
 * `RULES_THIRTY_TWO_MARK`; gauntletEngine.js `getTableSchema`).
 */
export const FINAL_ACT_CHIPS = 1.2;
/** 8막's cases, 사건 43 to the finale (actCardGate.js `ACT_START_CASES` opens it at 43). */
export const FINAL_ACT_CASES = Object.freeze(["case43", "case44", "case45", "case46", "case47", "case48", "case49", "final"]);

/** The numbers twist `id` lays over a board under 13-e's climb: `moves` (a way of signing) or the twist's own, with the climb's chips. */
export function getClimbMoves(id, moves = null) {
  if (!Object.hasOwn(CLIMB_CHIPS, id)) return moves;
  if (id === "signedByName") return moves ? { ...moves, chipsFactor: (moves.chipsFactor ?? 1) * CLIMB_CHIPS.signedByName } : moves;
  return { ...(ALL_ACT_TWIST_RULES[id].schema ?? null), chipsFactor: CLIMB_CHIPS[id] };
}

/** The way a case was signed (its open snapshot's `signed`): `name` when chosen, `terms` otherwise. */
export const readSignWay = (signed) => (signed === "name" ? "name" : "terms");
/** The devices an act's twist may switch on; one a twist names outside it is not on. */
export const ACT_DEVICES = Object.freeze(["passedDown", "lateBill", "trainedWall", "onRecord", "signedByName"]);

/** The device twists' entries, in the same terms as `ACT_TWIST_RULES`. */
export const ACT_DEVICE_TWIST_RULES = Object.freeze({
  passedDown: Object.freeze({ label: "PASSED DOWN", act: 1, devices: Object.freeze(["passedDown"]) }),
  lateBill: Object.freeze({ label: "LATE BILL", act: 2, devices: Object.freeze(["lateBill"]), schema: Object.freeze({ chipsFactor: LATE_BILL_CHIPS }) }),
  trainedWall: Object.freeze({ label: "TRAINED WALL", act: 4, devices: Object.freeze(["trainedWall"]) }),
  onRecord: Object.freeze({ label: "ON RECORD", act: 6, devices: Object.freeze(["onRecord"]) }),
  signedByName: Object.freeze({ label: "SIGNED BY NAME", act: 8, devices: Object.freeze(["signedByName"]) }),
});

const cases = (ids, id) => Object.fromEntries(ids.map((n) => [`case${String(n).padStart(2, "0")}`, id]));

/**
 * The cases each device twist is dealt in. Not an act's first case (a quiet
 * table) or its last (a peak), not 사건 01-03 (the ladder), not the rest cases
 * (42, 45, 47), and not 사건 21, written as the season's quietest.
 */
export const ACT_DEVICE_CASES = Object.freeze({
  ...cases([4, 5, 6], "passedDown"),
  ...cases([10], "lateBill"),
  ...cases([20, 22, 23], "trainedWall"),
  ...cases([32, 33, 34, 35], "onRecord"),
  ...cases([44, 46, 48, 49], "signedByName"),
});

/** The device twists whose engine part is in: only these are dealt. */
export const ACT_DEVICE_TWISTS_DEALT = Object.freeze(["passedDown", "lateBill", "trainedWall", "onRecord", "signedByName"]);

/** Every twist, 3, 5 and 7 and the device ones, by id. */
export const ALL_ACT_TWIST_RULES = Object.freeze({ ...ACT_TWIST_RULES, ...ACT_DEVICE_TWIST_RULES });

/* ------------------------------------------- G36 NEW GAME+ 비틀기 자리 */

/**
 * G36 (RULES_MARK 9, the user's 「전부 1」 of 2026-11-25): a season begun with
 * NEW GAME+ deals the act twists in other places, drawn from the season's seed
 * (the run's `twistSeed`, its run id), so the second season's table is not
 * the first one learned by heart. A twist only moves inside its group, the
 * pairs the story holds together: acts 3, 5 and 7 (the board's numbers: a
 * merger, scattered seats, a hearing), acts 1 and 2 (a cost passed on: the
 * loss handed down, the bill that comes late) and acts 4 and 6 (what the table
 * keeps of you: the wall that learned, the statement on record). 8막's
 * signature stays where the season ends. A slot keeps its cases: the twist
 * that moves to act 2 is dealt in 사건 10 only, the one that moves to act 1
 * in 사건 04-06. At least one group always moves.
 */
export const TWIST_SHUFFLE_GROUPS = Object.freeze([
  Object.freeze(["merger", "scattered", "hearing"]),
  Object.freeze(["passedDown", "lateBill"]),
  Object.freeze(["trainedWall", "onRecord"]),
]);

const permutations = (items) => (items.length <= 1 ? [items] : items.flatMap((item, at) => permutations([...items.slice(0, at), ...items.slice(at + 1)]).map((rest) => [item, ...rest])));
const GROUP_ORDERS = TWIST_SHUFFLE_GROUPS.map(permutations);
/** A unit draw off a string; written out, as this module imports nothing. */
function unitOf(seed) {
  let hash = 2166136261;
  for (const character of String(seed)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 2246822519) >>> 0;
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

/**
 * 15-d (RULES_MARK 34, the user's 「전부 1」 of 2026-12-03, Q15-4 (1)): the
 * groups a NEW GAME+ season's last ending places, and how: for each, the
 * twist each of the group's slots deals (in `TWIST_SHUFFLE_GROUPS` order).
 * Every order here moves at least one twist, so a season that follows an
 * ending always has a moved group. Told by the ending:
 *
 * - collapse (압박과 붕괴): the bill comes first (뒤늦은 청구서 1막, the loss
 *   handed down 2막), and the hearing opens the middle (청문회 3막, 합병 7막).
 * - quiet-cover (보호와 은폐): the bill comes first, and the people scatter
 *   first (흩어진 자리 3막, 합병 5막).
 * - open-oversight (공개와 개입): what was said in the open is held early
 *   (진술 고정 4막, the learned wall 6막), and 청문회 3막, 합병 5막, 흩어진 자리 7막.
 * - open-question (질문과 계승): 진술 고정 4막, and 흩어진 자리 3막, 청문회 5막, 합병 7막.
 * - evidence-reform (증거와 개혁): 청문회 3막, 흩어진 자리 5막, 합병 7막.
 * - cold-justice (절차와 책임): 청문회 3막, 합병 5막, 흩어진 자리 7막.
 * - human-record (사람과 기록): 흩어진 자리 3막, 합병 5막, 청문회 7막.
 * - field-pact (현장과 협약): 흩어진 자리 3막, 청문회 5막, 합병 7막.
 * - profitable-silence (성과와 침묵): the merger stays, 청문회 5막, 흩어진 자리 7막.
 *
 * 1·2막 or 4·6막 alone moved the next season's endings by 0.5~1.7 points (600
 * paired NEW GAME+ seasons, 15차-측정 15-d), so those four endings move 3·5·7막
 * too. The other groups are drawn from the season's seed, as G36 draws them.
 */
const twistOrder = (...twists) => Object.freeze(twists);
const BILL_FIRST = twistOrder("lateBill", "passedDown");
const SAID_FIRST = twistOrder("onRecord", "trainedWall");
export const ENDING_TWIST_ORDERS = Object.freeze({
  collapse: Object.freeze({ 1: BILL_FIRST, 0: twistOrder("hearing", "scattered", "merger") }),
  "quiet-cover": Object.freeze({ 1: BILL_FIRST, 0: twistOrder("scattered", "merger", "hearing") }),
  "open-oversight": Object.freeze({ 2: SAID_FIRST, 0: twistOrder("hearing", "merger", "scattered") }),
  "open-question": Object.freeze({ 2: SAID_FIRST, 0: twistOrder("scattered", "hearing", "merger") }),
  "evidence-reform": Object.freeze({ 0: twistOrder("hearing", "scattered", "merger") }),
  "cold-justice": Object.freeze({ 0: twistOrder("hearing", "merger", "scattered") }),
  "human-record": Object.freeze({ 0: twistOrder("scattered", "merger", "hearing") }),
  "field-pact": Object.freeze({ 0: twistOrder("scattered", "hearing", "merger") }),
  "profitable-silence": Object.freeze({ 0: twistOrder("merger", "hearing", "scattered") }),
});

/** The acts (1-8, ascending) whose twist the ending `ending` moves (15-d), or [] for an ending that places none. */
export function getEndingTwistActs(ending) {
  if (typeof ending !== "string" || !Object.hasOwn(ENDING_TWIST_ORDERS, ending)) return [];
  return Object.entries(ENDING_TWIST_ORDERS[ending])
    .flatMap(([group, placed]) => TWIST_SHUFFLE_GROUPS[group].filter((slot, at) => placed[at] !== slot))
    .map((slot) => ALL_ACT_TWIST_RULES[slot].act)
    .sort((a, b) => a - b);
}

const shuffles = new Map();
/**
 * The twist each slot deals in a season of seed `seed`: { slot: twist }, only
 * the slots that moved. 15-d: with `ending` (the last season's, under RULES_MARK
 * 34) the groups that ending places are laid as `ENDING_TWIST_ORDERS` has them; the
 * rest as the seed draws them. With none it is G36's, as it was.
 */
export function getTwistShuffle(seed, ending = null) {
  const placed = typeof ending === "string" && Object.hasOwn(ENDING_TWIST_ORDERS, ending) ? ENDING_TWIST_ORDERS[ending] : null;
  const key = placed ? `${seed}|${ending}` : String(seed);
  if (!shuffles.has(key)) {
    let moved = {};
    for (let attempt = 0; attempt < 16 && !Object.keys(moved).length; attempt += 1) {
      moved = {};
      GROUP_ORDERS.forEach((orders, group) => {
        const order = placed?.[group] ?? orders[Math.floor(unitOf(`${seed}:${group}:${attempt}`) * orders.length)];
        TWIST_SHUFFLE_GROUPS[group].forEach((slot, at) => {
          if (order[at] !== slot) moved[slot] = order[at];
        });
      });
    }
    if (shuffles.size > 64) shuffles.clear();
    shuffles.set(key, Object.freeze(moved));
  }
  return shuffles.get(key);
}

/** The act's twist a case is dealt under the next rules, or null; `shuffle` (G36) moves it to another slot's. */
export function actTwistFor(caseId, dealt = ACT_DEVICE_TWISTS_DEALT, shuffle = null) {
  if (typeof caseId !== "string") return null;
  const slot = Object.hasOwn(ACT_TWIST_CASES, caseId) ? ACT_TWIST_CASES[caseId] : Object.hasOwn(ACT_DEVICE_CASES, caseId) ? ACT_DEVICE_CASES[caseId] : null;
  const id = slot && shuffle && Object.hasOwn(shuffle, slot) ? shuffle[slot] : slot;
  if (!id) return null;
  return Object.hasOwn(ACT_TWIST_RULES, id) || dealt.includes(id) ? id : null;
}

/** Whether the twist `id` switches on `device`, which has to be one `ACT_DEVICES` allows. */
export function twistHasDevice(id, device) {
  if (!ACT_DEVICES.includes(device) || typeof id !== "string" || !Object.hasOwn(ACT_DEVICE_TWIST_RULES, id)) return false;
  return ACT_DEVICE_TWIST_RULES[id].devices.includes(device);
}