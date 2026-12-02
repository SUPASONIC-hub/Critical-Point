/**
 * Canon check.
 *
 * Every case hangs off one loan -- 대출번호 2023-0412 -- and fifty-five cases
 * written by many hands restate its facts: the day the committee sat, the minute
 * the dissent was returned, the floor the team worked on, how many people the
 * borrower employed. By 2026-09 the five 프롤로그 chapters gave three approval
 * dates and three rejection times, and two of those were evidence-turn reveals,
 * so a player who unlocked both held facts that could not both be true.
 *
 * `docs/canon.md` is the prose; `CANON` below is the same table in a form a
 * script can hold the copy to. Each fact says how copy states it (`find`, whose
 * capture groups are the value) and what it is allowed to say (`allow`). A fact
 * is looked for only in the files that talk about it (`files`), because the
 * season has other committees, other floors and other 12 Aprils.
 *
 * A pattern is written as wide as the copy lets it be. The first table matched
 * one sentence shape per fact, in the files that held it that day, so "반려 시각
 * 13:40" and a wrong head-count in 사건 11 both passed (audit of 2026-10-07).
 * A fact is now read in every file that can state it, and a time or a count is
 * matched by what it stands next to rather than by the sentence around it.
 *
 * The check reads source text, not the built graph, so it needs no imports from
 * `src/` and cannot be fooled by a table a generator never reads.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROLOGUE = /src\/nodes\/prologue\d+\.js$/;
// The Korean copy. The English and Japanese files (src/locales/en, ja) are read
// only by a fact that says what to look for in their words: they also hold the
// Korean lines they translate, as keys, which the Korean files already answer for.
const SEASON = /src\/(?!locales\/)/;
/** The named case files, and every file but them. */
const caseFiles = (names) => new RegExp(`src/nodes/(?:${names})\\.js$`);
const seasonBut = (names) => new RegExp(`src/(?!locales/|nodes/(?:${names})\\.js$)`);
/** Every file but the named case files, in all three languages (2026-11-04). */
const everyLanguageBut = (names) => new RegExp(`src/(?!(?:locales/(?:en|ja)/)?nodes/(?:${names})\\.js$)`);
/** The two files that sum every case up in a line or two. */
const SUMMARIES = "|src/gameCases\\.js$|src/caseCopy\\.js$";
/** Where the March vote of 사건 23 is counted: the case, the Monday after, the summaries. */
const AGM = new RegExp(`${caseFiles("case23|case24").source}${SUMMARIES}`);

// A clock time the way copy writes one: 13:32, 13시 32분, 오후 1시 32분.
const TIME = "(오후 |저녁 |밤 )?(\\d{1,2})(?:시 ?|:)(\\d{1,2})분?";
// What may sit between a word and the time it is given: a particle, a name, a
// label's colon. No full stop, comma or double quote, so the time belongs to
// the same clause, and no digit, so "반려 3시간 뒤" is not a time of day.
const GAP = '[^.,"\\d]{0,14}?';
// A rank the bank prints beside a name. The longer of two that share a head
// comes first, so 대표이사 is not read as 대표.
const RANK = "(팀장|상무|전무|부장|차장|과장|실장|대리|부회장|회장|사장|본부장|대표이사|대표|주임|계장)";
// Words that put a sentence in the afternoon of the 2023 return (and 후회,
// which is only ever said of it): read around a match as its `context`.
const RETURN_CONTEXT = /반려|3년 전|2023|반대 의견|0412|13:32|후회/;

/** The loan, the people around it, and the building they worked in. */
export const CANON = [
  {
    id: "loan-number",
    fact: "the loan is 대출번호 2023-0412",
    files: SEASON,
    // The second shape is the number standing alone: 2023-0421 is a typo of
    // this loan wherever it is. 인사 제2023-1187호 is not a 2023-0... number.
    find: /대출번호 (\d{4}-\d{4})|(?<![\d-])(2023-0\d{3})(?![\d-])/g,
    allow: ["2023-0412"],
  },
  {
    id: "loan-amount",
    fact: "the loan is 310억 원",
    files: SEASON,
    find: /플로우온(?:,| 운영자금|에 나갈|이 은행에서)? ([\d,]+)억|KD은행이 ([\d,]+)억을 빌려준 플로우온|\(대출 잔액 ([\d,]+)억\)/g,
    allow: ["310"],
  },
  {
    id: "loan-amount-named",
    fact: "a loan the 프롤로그 and the case summaries put a figure on is this one, 310억",
    files: new RegExp(`${PROLOGUE.source}${SUMMARIES}`),
    find: /(?<![\d,])([\d,]+)억(?: 원)?(?:짜리)? (?:대출|심사)|(?<![\d,])([\d,]+)억은 (?:승인됐|나갔)/g,
    // 사건 48's loan is 루프나우's 290억, and the summaries name it.
    except: /루프나우/,
    allow: ["310"],
  },
  {
    id: "committee-date",
    fact: "the loan committee sat on 27 April 2023",
    files: PROLOGUE,
    find: /심사위원회(?:는|까지|로)? ?(?:이달 |4월 )(\d+)일/g,
    allow: ["27"],
  },
  {
    id: "approval-date",
    fact: "2023-0412 was approved on 27 April 2023, not on the day the file landed",
    files: SEASON,
    find: /(?:승인된 |승인 -- )(\d+)월 (\d+)일|(\d+)월 (\d+)일(?:에)? (?:반려와 )?승인|(\d+)\/(\d+) (?:반려·)?승인/g,
    allow: ["4 27"],
  },
  {
    id: "sale-start",
    fact: "the product went on sale the day the loan was approved",
    files: SEASON,
    find: /판매 개시(?:일은)? (\d+)월 (\d+)일/g,
    allow: ["4 27"],
  },
  {
    id: "rejection-time",
    fact: "the dissent was returned at 13:32, twenty-eight minutes before the committee",
    files: SEASON,
    // Either order: "반려 서명은 13:32", "13시 32분에 반대 의견을 반려한".
    // "반려된 지 세 시간 뒤" and "반려 3시간 뒤" date something else by it.
    find: new RegExp(`반려(?!된 지| \\d+시간)${GAP}${TIME}|${TIME}(?:에|,)? (?:반대 의견서?[가을를] )?반려(?!된 지| \\d+시간)`, "g"),
    allow: ["13 32", "오후 1 32"],
  },
  {
    id: "disposal-time",
    fact: "the dissent was switched from 보관 to 폐기 at 18:44 the same day",
    files: SEASON,
    find: new RegExp(`폐기${GAP}${TIME}|변경 신청: 윤상혁 계정 ${TIME}`, "g"),
    allow: ["18 44", "저녁 6 44"],
  },
  {
    id: "transfer-draft",
    fact: "the transfer notice was drafted at 16:32 on the day of the rejection",
    files: PROLOGUE,
    find: /작성 시각(?:은)? 4월 (\d+)일 (\d+)시 (\d+)분 -- 반려|작성 시각은 4월 (\d+)일 (\d+)시 (\d+)분, 반대 의견서가|공용 계정이 4월 (\d+)일 (\d+)시 (\d+)분에/g,
    allow: ["27 16 32"],
  },
  {
    id: "reported-ratio",
    fact: "the reported debt ratio was 179.6%",
    files: SEASON,
    find: /(?:보고된|보고) 부채비율[^.]{0,40}?(\d+\.\d)%|보고치 (\d+\.\d)%/g,
    allow: ["179.6"],
  },
  {
    id: "ratio-values",
    fact: "a ratio around the 180% line is one of the loan's two: 179.6% reported, 184.2% rebuilt",
    // 프롤로그 01 is 온새포장's file, the autumn before: it has its own two.
    files: seasonBut("prologue01"),
    find: /(?<![\d.])(1[78]\d\.\d)%/g,
    allow: ["179.6", "184.2"],
  },
  {
    id: "trainee-ratio-values",
    fact: "온새포장's ratio goes from 178.4% to 184.7% (프롤로그 01)",
    files: caseFiles("prologue01"),
    find: /(?<![\d.])(1[78]\d\.\d)%/g,
    allow: ["178.4", "184.7", "179.6", "184.2"],
  },
  {
    id: "ratio-is-a-ratio",
    fact: "179.6 is a percentage, never an amount of money",
    files: SEASON,
    find: /(179\.6억)/g,
    allow: [],
  },
  {
    id: "true-ratio",
    fact: "the debt ratio before the revenue was moved was 184.2%",
    files: SEASON,
    find: /(?:다시 세운 부채비율|조정 전 실제치|실제 부채비율)[^.]{0,12}?(\d+\.\d)%/g,
    allow: ["184.2"],
  },
  {
    id: "moved-revenue",
    fact: "268억 of December's 412억 was booked four weeks early",
    files: SEASON,
    find: /매출 (\d+)억 (?:가운데|중) (\d+)억/g,
    allow: ["412 268"],
  },
  {
    id: "dissent-team",
    fact: "the analyst wrote the dissent in 기업금융전략팀",
    files: SEASON,
    find: /KD은행 (기업\S+팀)에서[^.]{0,30}반대 의견/g,
    allow: ["기업금융전략팀"],
  },
  {
    id: "dissent-pages",
    fact: "the dissent is eleven pages, 첨부 7",
    // Not prologue 04: its 「빠진 18쪽」 is another document (a 22-page manual
    // handed out as 4). The last two branches take a count written in digits
    // or attached to 쪽 since #209 wrote counts of ten or more in digits.
    files: seasonBut("prologue04"),
    find: /의견서(?:는| 최대)? (열\S*?|\d+) ?[장쪽]|(열\S*?|\d+) ?[장쪽]짜리 (?:반대 의견|문서가 일곱 번째)|첨부 7(?:'|의 쪽수:),? (\d+)쪽|(?:빠진|사라진) ([가-힣\d]+?) ?쪽|(?<![가-힣\d])(?:그 )?([가-힣\d]+?) ?쪽을 쓴 사람/g,
    allow: ["열한", "11"],
  },
  {
    id: "team-floor",
    fact: "기업금융전략팀, its 심사실 and its 팀장실 are on the 6th floor of the head office",
    files: SEASON,
    find: /본점 (\d+)층 (?:기업금융전략팀|팀장실|심사실)/g,
    allow: ["6"],
  },
  {
    id: "review-team-floor",
    fact: "기업대출심사팀 and its records room are on the 8th floor",
    files: SEASON,
    find: /(\d+)층 기업대출심사팀/g,
    allow: ["8"],
  },
  {
    id: "committee-floor",
    fact: "대출심사위원회 meets on the 8th floor",
    files: SEASON,
    find: /(\d+)층 대출심사위원회/g,
    allow: ["8"],
  },
  {
    id: "borrower-staff",
    fact: "플로우온 employs 1,140 people",
    // The three files that are about 플로우온 itself. Elsewhere 직원 counts
    // other firms: 루프나우's 214, a 계열사's 400.
    files: caseFiles("prologue02|case01|case09"),
    // Three digits and up: a supplier's seven people are not the borrower's.
    find: /직원(?:은|이)? ([\d,]{3,})명/g,
    allow: ["1,140"],
  },
  {
    id: "borrower-staff-named",
    fact: "wherever 플로우온 직원 are counted, there are 1,140",
    files: SEASON,
    find: /플로우온,? 직원(?:은|이)? ([\d,]+)명/g,
    allow: ["1,140"],
  },
  {
    id: "night-shift-2023",
    fact: "플로우온's night shift is 380 people, 181 of them on contract",
    files: caseFiles("prologue\\d+|case09"),
    find: /야간조 ([\d,]+)명(?: 중 계약직 ([\d,]+)명)?/g,
    allow: ["380", "380 181"],
  },
  {
    id: "night-shift-later",
    fact: "the night shift is 80 people by 사건 16",
    files: new RegExp(`${caseFiles("case16|case17|case23").source}${SUMMARIES}`),
    find: /야간조 ([\d,]+)명|야간 인력 ([\d,]+)명/g,
    // 사건 16 sets one robot against one person: "야간조 1명".
    allow: ["80", "1"],
  },
  {
    id: "father-branch",
    fact: "오상철 was the manager of 수원 매탄지점",
    files: SEASON,
    find: /(?:부천|수원) (\S+?지점)/g,
    allow: ["매탄지점"],
  },
  {
    id: "father-branch-city",
    fact: "매탄지점 is in 수원",
    files: SEASON,
    find: /(\S+) 매탄지점장/g,
    allow: ["수원"],
  },
  {
    id: "auditor-tenure",
    fact: "반재욱 is 감사팀 17년차 in 2023 and twenty years at the bank by the main season; never 3년차",
    files: SEASON,
    find: /(?:감사팀|조사역) (\d+)년차|(\d+)년차 조사역|반재욱(?:은|이|의)? (\d+)년차/g,
    allow: ["17"],
  },
  {
    id: "auditor-notebook",
    fact: "반재욱's notebook holds 47 names",
    files: SEASON,
    // 도윤하's 스프링 수첩 also holds 47 (프롤로그 04); it is written "이름
    // 47개" and is not read here.
    find: /수첩(?:에 적힌| 속)? 이름 (\d+)명|반재욱의 수첩 (?:속 )?(\S+?) ?명|내보낸 (\S+?) ?명의 이름|수첩 (\d+)명 (?:중|가운데)|반재욱의 (\d+)명|(\d+)명의 이름이 적힌 수첩|적힌 이름 (\d+)개\. 정리된/g,
    allow: ["47", "마흔일곱"],
  },
  {
    id: "plaintiffs",
    fact: "1,740 people were harmed; 1,528 have papers and 212 do not",
    files: SEASON,
    find: /원고 ([\d,]{3,})명|피해자 ([\d,]{3,})명|서류 있는 ([\d,]+)명|서류(?:가)? 없는 ([\d,]+)명/g,
    // 31 is what is left of the 212 after the second compensation standard.
    allow: ["1,740", "1,528", "212", "31"],
  },
  {
    id: "reaction-participants",
    fact: "the 트리거랩 반응 기록 that was sold and then leaked is 63 people's",
    // 사건 46 burns or keeps the 원본 of that same record; it said 14 people
    // until this fact was read there. 사건 13's survey and 사건 19's 1기 are
    // other head-counts, so the fact is read only where the record is.
    files: new RegExp(`${caseFiles("case30|case37|case46|finalCase").source}${SUMMARIES}`),
    find: /참가자 (\d+)명|(\d+)명의 반응 기록|반응 기록 (\d+)명분/g,
    allow: ["63"],
  },
  {
    id: "case19-days",
    fact: "사건 19 runs from 1월 19일 to 1월 22일",
    files: caseFiles("case19"),
    find: /clock: "1월 (\d+)일/g,
    allow: ["19", "20", "21", "22"],
  },
  {
    id: "case19-demolition",
    fact: "the 헌책방 is to come down on 1월 22일 06시, moved up from 4월 14일",
    files: new RegExp(`${caseFiles("case19").source}${SUMMARIES}`),
    find: /철거 예정(?:일이 '| )1월 (\d+)일|새 예고문: 1월 (\d+)일|셔터의 1월 (\d+)일|날짜가 1월 (\d+)일로|4월에서 1월 (\d+)일로/g,
    allow: ["22"],
  },
  {
    id: "case19-change-notice",
    fact: "the change of date was filed on 1월 16일, a Friday evening",
    files: caseFiles("case19"),
    find: /변경 신고일은 1월 (\d+)일|철거일이 1월 (\d+)일 금요일/g,
    allow: ["16"],
  },
  {
    id: "tower-floors",
    fact: "르하임 고덕, the 평택 tower, is 22 floors in April and in June",
    files: /src\/nodes\/case(?:26|31)\.js$/,
    find: /(\d+)층(?:짜리)? (?:오피스텔|건물)|(\d+)층 중/g,
    allow: ["22"],
  },

  // The afternoon of 27 April 2023 ("The loan's timeline" in docs/canon.md).
  // Four of its clock times were in the table; these are the rest.
  {
    id: "committee-hour",
    fact: "대출심사위원회 opens at 14:00 on 27 April, and the loan is approved there",
    files: PROLOGUE,
    find: /(오후 )?(\d{1,2})시(?: (\d+)분)?,? (?:본점 \d+층 )?대출심사위원회|오늘 (오후 )?(\d{1,2})시(?: (\d+)분)?에 승인된/g,
    allow: ["오후 2", "14"],
  },
  {
    id: "committee-countdown",
    fact: "13:32 is 28 minutes before the committee opens, and 08:20 is 5시간 40분 before",
    files: PROLOGUE,
    find: /개회 (\d+)분 전|개회까지 (\d+)시간 (\d+)분/g,
    allow: ["28", "5 40"],
  },
  {
    id: "committee-countdown-summary",
    fact: "the case summaries put the rejection 28 minutes before the committee",
    files: new RegExp(SUMMARIES.slice(1)),
    find: /개회 (\d+)분 전, (?:한서윤|그것은 회의실)/g,
    allow: ["28"],
  },
  {
    id: "agenda-length",
    fact: "안건 4번, the loan, takes 4분 12초",
    files: PROLOGUE,
    find: /안건 4번(?: 소요 시간 --)? (\d+)분 (\d+)초/g,
    allow: ["4 12"],
  },
  {
    id: "call-before-rejection",
    fact: "the call from 팀장실 to 한서윤's desk is logged at 13:21",
    files: PROLOGUE,
    find: new RegExp(`${TIME}, (?:6층 )?팀장실 내선`, "g"),
    allow: ["13 21"],
  },
  {
    id: "call-length",
    fact: "that call lasts eleven minutes and ends as the dissent is returned",
    files: caseFiles("prologue03"),
    find: /통화 시간 (\d+)분|한서윤 자리, (\d+)분|한서윤 자리로 (\d+)분짜리 통화|(\d+)분짜리 통화가 끝나자|'(\d+)분 통화가 끝나자/g,
    allow: ["11"],
  },
  {
    id: "script-written",
    fact: "「스마트물류 3호 응대 요령」 was written at 16:05 on 27 April, two hours after the approval",
    files: PROLOGUE,
    find: /응대 요령[^"]{0,90}?4월 (\d+)일 (\d{1,2})시 0?(\d{1,2})분|대본 작성: [^"]{0,30}?4월 (\d+)일 (\d{1,2})시 0?(\d{1,2})분/g,
    allow: ["27 16 5"],
  },
  {
    id: "script-after-approval",
    fact: "the product reaches the counter two hours after the approval",
    files: new RegExp(`${PROLOGUE.source}${SUMMARIES}`),
    find: /승인(?:이 난 지|된 날)? (\S+) ?시간 (?:뒤|만에)|승인된 대출이 (\S+) 시간 만에/g,
    allow: ["두", "2"],
  },
  {
    id: "script-pages",
    fact: "the 22-page 설명서 reaches the counters as 4 pages",
    files: caseFiles("prologue04"),
    find: /(\d+)쪽에서 (\d+)쪽으로|배포본 (\d+)쪽 (?:→|\/) (?:원본 )?(\d+)쪽|설명서 (\d+)쪽 -- 창구 배포본 (\d+)쪽|(\d+)쪽 중 (\d+)쪽|배포본 (\d+)쪽과 원본 (\d+)쪽/g,
    allow: ["22 4", "4 22"],
  },
  {
    id: "second-standard",
    fact: "the second compensation standard accepts 181 of the 212 without papers and leaves 31",
    files: new RegExp(`${caseFiles("case47").source}${SUMMARIES}`),
    find: /212명 (?:중|가운데) (\d+)명|(?<![\d,])(\d+)명(?:은|의|이)? (?:연휴 안|연휴 중|오늘 18시|오늘 동의|입금|추석 안에|추석을 쇠고)|(\d+)명에게 (?:나갈 돈은 )?118억|-- (\d+)명 118억/g,
    allow: ["181", "31"],
  },

  // The people ("The people" in docs/canon.md): what each is called and when,
  // in the shapes copy writes it. A rank is read wherever it stands beside the
  // name; the dated turns are read where the season states them.
  {
    id: "yun-post-2023",
    fact: "윤상혁 was 기업금융전략팀장 in 2022-23",
    files: SEASON,
    find: /(?:당시|전) (\S+?팀)장 윤상혁|전 (기업\S+?팀)장(?! 임경수)/g,
    allow: ["기업금융전략팀"],
  },
  {
    id: "yun-rank-2023",
    fact: "윤상혁 is 팀장 in the 프롤로그",
    files: PROLOGUE,
    find: new RegExp(`윤상혁 ${RANK}|${RANK} 윤상혁`, "g"),
    allow: ["팀장"],
  },
  {
    id: "yun-rank",
    fact: "윤상혁 is 팀장, then 그룹전략실 상무, then KD캐피탈 대표이사",
    files: SEASON,
    find: new RegExp(`윤상혁 ${RANK}|${RANK} 윤상혁`, "g"),
    allow: ["팀장", "상무", "대표", "대표이사"],
  },
  {
    id: "han-rank-2023",
    fact: "한서윤 is 과장 in the 프롤로그",
    files: PROLOGUE,
    find: new RegExp(`한서윤 ${RANK}|${RANK} 한서윤`, "g"),
    allow: ["과장"],
  },
  {
    id: "han-rank",
    fact: "한서윤 is 기업금융전략팀 과장, then 트리거랩 실장",
    files: SEASON,
    find: new RegExp(`한서윤 ${RANK}|${RANK} 한서윤`, "g"),
    allow: ["과장", "실장"],
  },
  {
    id: "oh-rank",
    fact: "오진우 is 대리",
    files: SEASON,
    find: new RegExp(`오진우 ${RANK}|${RANK} 오진우`, "g"),
    allow: ["대리"],
  },
  {
    id: "baek-rank",
    fact: "백아린 is 그룹전략실 차장",
    files: SEASON,
    find: new RegExp(`백아린 ${RANK}|${RANK} 백아린`, "g"),
    allow: ["차장"],
  },
  {
    id: "im-post",
    fact: "임경수 is 기업대출심사팀장",
    files: SEASON,
    find: /(\S*팀장) 임경수/g,
    allow: ["기업대출심사팀장", "심사팀장"],
  },
  {
    id: "do-window",
    fact: "도윤하's window at 강서지점 is 4번 창구",
    files: SEASON,
    find: /강서지점 (\d+)번 창구/g,
    allow: ["4"],
  },
  {
    id: "do-tenure-2023",
    fact: "도윤하 is 입행 3년차 in 2023",
    files: SEASON,
    find: /입행 (\d+)년차|(\d+)년차 행원 도윤하/g,
    allow: ["3"],
  },
  {
    id: "minseo-code",
    fact: "이민서 is A-017",
    files: SEASON,
    find: /(A-\d{3})(?:은|이|는)? 이민서|(A-\d{3}) = 이민서|이민서의 (A-\d{3})/g,
    allow: ["A-017"],
  },
  {
    id: "participant-codes",
    fact: "the list of 63 runs A-001 to A-063",
    files: SEASON,
    find: /A-001(?:부터| ~) (A-\d{3})/g,
    allow: ["A-063"],
  },
  {
    id: "agm-vote",
    fact: "윤상혁's appointment passes at 찬성 50.6% (사건 23)",
    files: AGM,
    // "찬성 55%" is the pre-count and "찬성률 97.1%" last year's: neither is
    // a decimal standing right after the word.
    find: /(?:찬성|가결) (\d+\.\d)%/g,
    allow: ["50.6"],
  },
  {
    id: "agm-against",
    fact: "49.4% vote against the appointment (사건 23)",
    files: AGM,
    find: /반대 (\d+\.\d)%/g,
    allow: ["49.4"],
  },
  {
    id: "agm-followers",
    fact: "of the 49.4%, 22.7% is foreign institutions that follow 클리어보트",
    files: AGM,
    find: /외국인 기관(?:이)? (\d+\.\d)%/g,
    allow: ["22.7"],
  },
  {
    id: "agm-others",
    fact: "of the 49.4%, 18.7% is the other institutions; 국민연금's 8% is the rest",
    files: AGM,
    find: /그 밖의 기관(?:이)? (\d+\.\d)%/g,
    allow: ["18.7"],
  },
  {
    id: "yun-dismissal",
    fact: "윤상혁 is dismissed 5 to 3 (사건 43)",
    files: SEASON,
    find: /해임안 가결 -- 찬성 (\d+) · 반대 (\d+)|해임은 (\d+) ?대 (\d+)/g,
    allow: ["5 3"],
  },
  {
    id: "yun-sentence",
    fact: "the first trial gives 윤상혁 징역 3년, 집행유예 5년 (사건 44)",
    files: SEASON,
    find: /징역 (\d+)년(?:,|에)? 집행유예(?:\([^)]*\))? (\d+)년/g,
    allow: ["3 5"],
  },
  {
    id: "baek-resignation",
    fact: "백아린 hands in her resignation on 3월 27일",
    files: SEASON,
    find: /(\d+)월 (\d+)일에 낸 사표/g,
    allow: ["3 27"],
  },
  {
    id: "baek-report",
    fact: "백아린 files the 공익신고 on 6월 19일",
    files: SEASON,
    find: /공익신고 접수 (\d+)월 (\d+)일|(\d+)월 (\d+)일, 그가 금융감독원에 공익신고/g,
    allow: ["6 19"],
  },
  {
    id: "im-death",
    fact: "임경수 dies before dawn on 9월 15일 (사건 45)",
    files: SEASON,
    find: /임경수 별세: (\d+)월 (\d+)일/g,
    allow: ["9 15"],
  },
  {
    id: "echo-replaced",
    fact: "노아 replaces 에코 at 2월 1일 00:00 (사건 20)",
    files: SEASON,
    find: /노아 전환 완료: (\d+)월 (\d+)일 (\d+):(\d+)/g,
    allow: ["2 1 00 00"],
  },
  {
    id: "father-year",
    fact: "오상철 delayed the approval in 2009",
    files: SEASON,
    find: /(\d{4})년, 수원 매탄지점장|오상철 -- (\d{4})년|(\d{4})년 (?:지점장 교체 검토서|인사 공고 사본)/g,
    allow: ["2009"],
  },
  {
    id: "father-after",
    fact: "오상철 was moved three months later and retired five years after",
    files: caseFiles("prologue01"),
    find: /([^\s"']+ 달) 뒤 (?:오상철은|관리 부서 발령)|(\d+)년 뒤 명예퇴직/g,
    allow: ["석 달", "5"],
  },
  {
    id: "han-borrowed-line",
    fact: "한서윤's one 자네 is '이건 자네를 위한 겁니다', borrowed from 윤상혁",
    files: caseFiles("prologue03"),
    find: /이건 (\S+?)[을를] 위한 겁니다/g,
    allow: ["자네"],
  },
  {
    id: "han-one-jane",
    fact: "in the 프롤로그 a scene 한서윤 speaks has 자네 only in that one line",
    files: PROLOGUE,
    // Read only under `speaker: "한서윤"`: the scenes other people speak are
    // full of 자네, and it is theirs.
    speaker: "한서윤",
    find: /(자네)(?!를 위한 겁니다)/g,
    allow: [],
  },
  {
    id: "cast-old-names",
    fact: "the renamed people (11-13) go by their new names; the old ones live only in castAliases.js",
    files: /src\/(?!locales\/|castAliases\.js$)/,
    find: /(류세아|주은채|연시우|도건우|표세린|백다온|우지환|은재하)/g,
    allow: [],
  },
  {
    id: "kd-owner-name",
    fact: "KD금융그룹's largest shareholder is 킹스데일 파트너스 (Kingsdale Partners), New York",
    files: SEASON,
    find: /(킹[가-힣]{1,3}) 파트너스|(K[a-z]+dale) Partners/g,
    allow: ["킹스데일", "Kingsdale"],
  },
  {
    id: "kd-owner-stake",
    fact: "킹스데일 holds about 30% of KD금융그룹, the largest single holding, inside the 외국인 68%",
    files: SEASON,
    find: /킹스데일[^."\d]{0,24}?지분 ?(?:약 )?(\d{1,2}(?:\.\d)?)%|지분 ?(?:약 )?(\d{1,2}(?:\.\d)?)%[^."\d]{0,12}킹스데일/g,
    allow: ["30"],
  },
  {
    id: "crisis-group-launch",
    fact: "KD금융그룹 launched in 2008, the year of the world financial crisis (docs/canon.md, The crisis years)",
    files: SEASON,
    find: /(\d{4})년 (?:KD)?금융 ?그룹 (?:출범|발족)/g,
    allow: ["2008"],
  },
  {
    id: "crisis-bank-sale",
    fact: "경동은행 was being sold to 킹스데일 in the spring of 1998, after the currency crisis (docs/canon.md, The crisis years)",
    files: SEASON,
    find: /(\d{4})년 봄, 경동은행/g,
    allow: ["1998"],
  },
  {
    id: "kd-account-name",
    fact: "the player's money is the KD은행 계좌 -- KD Bank account, KD銀行口座 -- one name in each language",
    // The table's words in the three languages (stage.purse). Read loosely --
    // a space, a capital or a 銀行 written apart -- so a variant is caught
    // rather than missed.
    files: /src\/(?:copy|locales\/(?:en|ja)\/screens)\/table\.js$/,
    find: /(KD ?은행 ?계좌|KD ?[Bb]ank [Aa]ccount|KD ?銀行 ?口座)/g,
    allow: ["KD은행 계좌", "KD Bank account", "KD銀行口座"],
  },
  {
    id: "advisory-fee-payee",
    fact: "해온파트너스 was wound up in 2025 (사건 08); 평택's 32억 of 2026 went to a new company at its address",
    // 사건 26 and the line that leads out of it. Until 2026-11-04 they named
    // 해온파트너스 itself as the payee and had it move its registered address
    // on 4월 24일, half a year after its wind-up was registered (A044).
    files: new RegExp(`${caseFiles("case26").source}|src/caseCopy\\.js$`),
    find: /(?:받은 곳은 |32억 -- |두 달 전 |32억 자문료[^.]{0,24}?(?:는|를 받아 간) )(해온파트너스(?:와 같은 주소의 새 법인)?)|(해온파트너스(?:와 같은 주소의 새 법인)?)[은는] 그날 오후 등기부의 주소를 옮/g,
    allow: ["해온파트너스와 같은 주소의 새 법인"],
  },

  // The audit of 2026-11-03 (122 findings, 26 of them sure) and the answers
  // that settled them. Some of these are words that must not stand beside a
  // name at all; a rule like that allows nothing, so each has a companion fact
  // that reads the right shape and goes silent if the copy stops saying it.
  //
  // `context` is read around the match (CONTEXT_REACH characters each side):
  // 한서윤 signs things in 2025 and 2026 as 실장, and only her part in the
  // 2023 return is never a signature.
  {
    id: "han-return-sign",
    fact: "한서윤's part in the 2023 return is the 「반려 버튼」 she pressed, never a 서명, 검토란, 승인란 or 반려란",
    files: SEASON,
    find: /한서윤[^.?!「」"]{0,24}?(서명(?!을 받|하라|해 달)|승인란|검토란|서명란|반려란)|(서명란|검토란|승인란|반려란)[^.?!「」"]{0,10}?한서윤/g,
    context: RETURN_CONTEXT,
    allow: [],
  },
  {
    id: "han-return-sign-voice",
    fact: "한서윤 does not say she signed the 2023 return",
    files: SEASON,
    speaker: "한서윤",
    find: /(서명은 제가|제가 서명|서명 하나를|이 칸에 서명|제 서명|자기 서명)/g,
    context: RETURN_CONTEXT,
    // 사건 37 (c37_island_reaction): five months into her 대기발령 she signs a
    // box of a 2026 paper after reading its first page only, as she returned
    // the dissent without reading it; the 「처럼」 rides on 「첫 장만 읽고」,
    // and the return is not called a signature (11-03 re-judgement, low).
    // Matched as the whole sentence, so another line saying it is still read.
    exceptSentence: "'저 이 칸에 서명했어요. 첫 장만 읽고요. 당신 반대 의견을 반려할 때처럼요.'",
    allow: [],
  },
  {
    id: "han-return-sign-pair",
    fact: "한서윤 and 백아린 are not 「the one who signed and the one who reported」: she pressed a button",
    files: SEASON,
    find: /(한 사람은 서명했고|서명한 (?:사람|쪽)[^."]{0,8}?신고한|서명한 쪽이 더)/g,
    allow: [],
  },
  {
    id: "han-return-button",
    fact: "the copy says 한서윤 pressed the 반려 버튼 (the shape the three rules above leave)",
    files: SEASON,
    find: /한서윤[^.?!"]{0,24}?(반려 버튼)|(반려 버튼)[^.?!"]{0,24}?한서윤/g,
    allow: ["반려 버튼"],
  },
  {
    id: "han-rank-then",
    fact: "한서윤 was 과장 in 2022-23, however the rank is written beside her name",
    files: SEASON,
    find: new RegExp(`한서윤 ?[(（](?:당시|전) ?${RANK}[)）]|${RANK}이던 한서윤`, "g"),
    allow: ["과장"],
  },
  {
    id: "minseo-rooftop",
    fact: "이민서's 옥탑방 is in 해방촌 (망원동 is 도윤하's)",
    files: SEASON,
    find: /([가-힣]+동|해방촌)(?: 언덕)?(?: 이민서의| 이민서네)? 옥탑|이민서(?:의|네)?[^."]{0,6}?([가-힣]+동|해방촌) 옥탑/g,
    allow: ["해방촌"],
  },
  {
    id: "kdcap-floor",
    fact: "KD캐피탈's floors are the building table's: 1 로비, 11 리스심사팀, 12 위험관리부, 17 자료실, 19 심사위원회, 20 대표이사실",
    files: SEASON,
    find: /KD캐피탈 (?:본사 )?(\d+)층/g,
    allow: ["1", "11", "12", "17", "19", "20"],
  },
  {
    id: "kdcap-dept-floor",
    fact: "위험관리부 is on KD캐피탈's 12th floor, 리스심사팀 on the 11th, the 대표이사실 on the 20th",
    files: SEASON,
    find: /(\d+)층 ?(?:· )?(위험관리부|리스심사팀|대표이사실|대표실)/g,
    allow: ["12 위험관리부", "11 리스심사팀", "20 대표이사실", "20 대표실"],
  },
  {
    id: "dept-arrival-gap",
    fact: "the fourth exception (3월 30일) is ten days before the analyst's first day at KD캐피탈 (4월 9일)",
    files: SEASON,
    find: /(?:부서에|당신이|내가) 오기 (\S+?) 전/g,
    allow: ["열흘"],
  },
  {
    id: "notebook-line-0724",
    fact: "반재욱's 2023-0412 page has 7월 24일 and the analyst's name on its sixth line",
    files: SEASON,
    find: /2023-0412 쪽[^"]{0,30}?(\S+)째 줄(?:에|:)? ?7월 24일/g,
    allow: ["여섯"],
  },
  {
    id: "erased-consent-pen",
    fact: "the 'agree' erased on the back page was written in pencil, never in pen",
    files: SEASON,
    find: /(만년필|볼펜|잉크|같은 펜|그 펜)[^."]{0,30}?지운 ['‘]?동의|지운 ['‘]?동의['’]?[^."]{0,30}?(만년필|볼펜|잉크|같은 펜|그 펜)|['‘]?동의['’]?라고 썼다가 지운 것도 (그 펜|같은 펜)/g,
    allow: [],
  },
  {
    id: "erased-consent-pencil",
    fact: "the copy says the erased 'agree' is pencil (the shape the rule above leaves)",
    files: SEASON,
    find: /지운 ['‘]?동의['’]?[^."]{0,30}?(연필)|지운 (연필) ['‘]?동의|(연필)[^."]{0,20}?지운 ['‘]?동의/g,
    allow: ["연필"],
  },
  {
    id: "nextmile-year",
    fact: "넥스트마일's offer of 42% of book value was made in 2025 (사건 01)",
    files: SEASON,
    find: /(\d{4})년 넥스트마일/g,
    allow: ["2025"],
  },
  {
    id: "gaeul-not-mullae",
    fact: "가을떡방 is in 망원시장 and 가온정밀 in 인천 남동공단; neither is in 문래동",
    files: SEASON,
    find: /(문래동)[^."]{0,20}?(?:문가을|떡집|가을떡방|떡방|가온정밀)|(?:문가을|가을떡방|가온정밀)[^."]{0,20}?(문래동)/g,
    allow: [],
  },
  {
    id: "gaon-place",
    fact: "가온정밀 is in 인천 남동공단 (the shape the rule above leaves)",
    files: SEASON,
    find: /(남동공단)(?: [가-힣]+)? 가온정밀|가온정밀 · (남동공단)/g,
    allow: ["남동공단"],
  },
  // The two trainee facts read the English and Japanese copy too (2026-11-04),
  // in the words the glossary gave them (#431): the analyst is a trainee /
  // 見習い, and other people's 수습 is "probation" / 試用 (사건 08, 49).
  // Each language's half is its own alternative of one pattern.
  {
    id: "trainee-after-1021",
    fact: "the analyst's traineeship ends on 2022-10-21 (프롤로그 01); after it the analyst is not called a trainee (수습 / trainee, on probation / 見習い, 試用)",
    files: everyLanguageBut("prologue01"),
    find: new RegExp(
      [
        // 수습이던 당신, 당신은 아직 수습
        '(수습(?:이던|인|이었던)? 당신|당신[^."]{0,8}?수습(?! 딱지))',
        // you're a trainee, you were the trainee, you, a trainee; you're on probation, your probation
        "\\b([Yy]ou(?:'re|’re| are| were)? (?:still |just |only )?(?:a |the )?(?:trainee|probationer)s?\\b|[Yy]ou, (?:a|the|still a) trainee\\b|[Yy]ou(?:'re|’re| are| were)? (?:still )?on probation\\b|[Yy]our probation\\b)",
        // 見習いのあなた, 見習いだったあなた, あなたはまだ見習い, 試用中のあなた
        '(見習い(?:の|だった|である|中の|期間中の)?あなた|あなた[^。、」"]{0,8}?見習い(?!の肩書きが取れ|を終え|が終わ|期間が終わ|卒業)|試用(?:期間)?中?のあなた|あなた[^。、」"]{0,8}?試用)',
      ].join("|"),
      "g",
    ),
    allow: [],
  },
  {
    id: "trainee-ended",
    fact: "the copy after 프롤로그 01 says the traineeship is over (the shape the rule above leaves)",
    files: everyLanguageBut("prologue01"),
    find: /(수습 딱지)를 (?:뗀|떼)|\b(traineeship) (?:ended|had ended|was over)|\b(trainee tag) (?:came|comes) off|(見習いの肩書き)が取れ|(見習い)を終え/g,
    allow: ["수습 딱지", "traineeship", "trainee tag", "見習いの肩書き", "見習い"],
  },
  {
    id: "second-standard-count",
    fact: "of the 212 without papers, 181 are inside the second compensation standard, however the sentence runs",
    files: SEASON,
    find: /배상 기준에 (?:들어간|든|들어온) ([\d,]+)명|두 번째 기준(?:에|을)[^."]{0,10}?([\d,]+)명/g,
    allow: ["181"],
  },
  // F3 X1 (2026-12-02): the case-text decisions of that day
  // (..\cp-archive\메모-20261202\결정-20261202.md Q1-Q8, 사건글-Q8-질문.md),
  // each held where the copy states it.
  {
    id: "transfer-order-after-files",
    fact: "사건 07's transfer order is dated the day after the 온새 심사 자료 went out in the analyst's name, not the day after a question (Q1)",
    files: SEASON,
    find: /작성일(?: =|이) [^."]{0,20}?(심사 자료|질문|물은|상환 조건)[^."]{0,20}? 다음 날|(질문한|자료가 나간) 날과 작성일/g,
    allow: ["심사 자료", "자료가 나간"],
  },
  {
    id: "gangseo-tellers",
    fact: "강서지점 had six tellers selling the product in 2023 (프롤로그 04, 사건 07; Q2)",
    files: SEASON,
    find: /창구(?: 담당)? (여섯|다섯|일곱|넷|네|셋|\d+) ?(?:명|사람|이름|칸)/g,
    allow: ["여섯", "6"],
  },
  {
    id: "gangseo-tellers-rest",
    fact: "of the six names on the target sheet, 도윤하 and the 3번 창구 teller are two and four more remain: 「그리고 네 사람 더」, 「나머지 다섯 사람」 (Q2)",
    files: caseFiles("case07"),
    find: /(그리고 \S+) 사람 더|(나머지 \S+) 사람/g,
    allow: ["그리고 네", "나머지 다섯"],
  },
  {
    id: "gangseo-sold-trust",
    fact: "what the 강서지점 tellers sold was the 신탁 product (KD 스마트물류 제3호 특정금전신탁), never a loan (Q3)",
    files: /src\//,
    find: /창구에서 (?:그 )?(대출|상품|신탁 상품|신탁)을 판|창구에서 팔린 (대출|상품|신탁 상품|신탁)|(대출|상품|신탁 상품)을 창구에서 판|窓口で(?:その)?(融資|ローン|商品|信託商品)を売っ|(融資|ローン|商品|信託商品)を窓口で売っ|窓口で売られた(融資|ローン|商品|信託商品)|\bsold (?:this|that|the) (loan|trust product|product) at (?:the counter|Window)/g,
    allow: ["상품", "신탁 상품", "신탁", "商品", "信託商品", "trust product", "product"],
  },
  {
    id: "han-signed-twelve-years-ago",
    fact: "the approval line 한서윤 signed was twelve years ago (프롤로그 05), not the 2023 return, where she pressed 반려 and signed nothing (Q8-8)",
    files: /src\//,
    find: /(열두 해 전|12년 전|3년 전|그때|그날)[^."']{0,6}승인란에 서명|\b(Twelve years ago|Three years ago|Back then|That day), I(?:'m| was|’m) the one who signed the approval line|(十二年前|三年前|あの時|あのとき)、?承認欄に署名/g,
    allow: ["열두 해 전", "12년 전", "Twelve years ago", "十二年前"],
  },
  {
    id: "gyeongpo-fireworks-date",
    fact: "the 경포 불꽃축제 is Friday 8월 28일 2026: 사건 42 the day before and the day, 번외 11 the morning after, 8월 29일 (Q8-6)",
    files: /src\//,
    find: /(\d{1,2})월 (\d{1,2})일[^."'·]{0,16}?불꽃축제 (다음 날|전날|당일)/g,
    allow: ["8 29 다음 날", "8 28 당일", "8 27 전날"],
  },
  {
    id: "prologue04-national-sales",
    fact: "프롤로그 04's national sales over 19 days are 2,140 건 and 214억 (Q7)",
    files: SEASON,
    find: /(\d+)일간 ([\d,]+)건 · ([\d,]+)억/g,
    allow: ["19 2,140 214"],
  },
];

/** How far around a match a `context` is read, each side. */
const CONTEXT_REACH = 60;
const valueOf = (match) => match.slice(1).filter((group) => group !== undefined).map((group) => group.trim()).join(" ");

const isComment = (line) => /^\s*(?:\/\/|\/\*|\*)/.test(line);

// What an `except` is read against: the statement and the clause leading up to
// it, not the whole line -- one line of a case file can hold a whole scene.
const nearby = (line, match) => line.slice(Math.max(0, match.index - 30), match.index + match[0].length + 10);

/**
 * The lines of a file that copy can stand on, each with its line number and the
 * speaker of the scene it is in: from a `speaker: "…"` line to the next one.
 * The facts and the calendar are both read from this one list, so a file is
 * split, and its comments are told from its copy, once however many passes
 * read it. A comment still names a speaker, as it did when every pass split the
 * text for itself.
 */
function copyLines(text) {
  const lines = [];
  let speaker = "";
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    speaker = line.match(/speaker: "([^"]+)"/)?.[1] ?? speaker;
    if (!isComment(line)) lines.push({ number: index + 1, line, speaker });
  }
  return lines;
}

/**
 * Every place the lines of `file` state a canon fact, agreeing or not. An entry
 * with a `speaker` is read only on the lines of a scene that speaker has; one
 * with a `context` only where that pattern stands near the match.
 */
function* canonStatements(lines, file) {
  for (const entry of CANON) {
    if (!entry.files.test(file)) continue;
    for (const { number, line, speaker } of lines) {
      if (entry.speaker && speaker !== entry.speaker) continue;
      for (const match of line.matchAll(entry.find)) {
        if (entry.context && !entry.context.test(line.slice(Math.max(0, match.index - CONTEXT_REACH), match.index + match[0].length + CONTEXT_REACH))) continue;
        const value = valueOf(match);
        const agrees = entry.allow.includes(value) || Boolean(entry.except?.test(nearby(line, match))) || Boolean(entry.exceptSentence && line.includes(entry.exceptSentence));
        yield { entry, agrees, file, line: number, found: match[0], value };
      }
    }
  }
}

/**
 * The year a date in `file` belongs to when it does not say ("The main
 * season's calendar" in docs/canon.md). The files that sum up every case can
 * be speaking of any of the four.
 */
export function canonYears(file, sideAfter = sideCasesAfter()) {
  const normalized = file.replaceAll("\\", "/");
  const prologue = normalized.match(/src\/nodes\/prologue(\d+)\.js$/);
  if (prologue) return Number(prologue[1]) === 1 ? [2022] : [2023];
  const numbered = normalized.match(/src\/nodes\/case(\d+)\.js$/);
  if (numbered) return Number(numbered[1]) <= 18 ? [2025] : [2026];
  if (/src\/nodes\/finalCase\.js$/.test(normalized)) return [2026];
  // F3 X1: a side case is set between the case it follows (`unlockAfter`) and
  // the next one, so it takes their years -- one, or two across the new year
  // (side02, after 사건 18 in 2025, is dated 2026-01-09).
  const side = normalized.match(/src\/nodes\/(side\d+)\.js$/)?.[1];
  const after = side && sideAfter[side];
  if (after) return [...new Set([caseYear(after), caseYear(nextCase(after))])];
  return [2022, 2023, 2025, 2026];
}

/** The year a season case is set in ("The main season's calendar"). */
export const caseYear = (caseId) => (caseId === "final" || Number(caseId.slice(4)) > 18 ? 2026 : 2025);
/** The season case after `caseId`: 사건 49 is followed by the finale. */
export const nextCase = (caseId) => (caseId === "case49" ? "final" : `case${String(Number(caseId.slice(4)) + 1).padStart(2, "0")}`);

let sideAfterRead = null;
/**
 * side id -> the case it follows, read from the text of src/nodes/sidePacks.js
 * (`{ id: "side01", …, unlockAfter: "case17", … }`), like every other source
 * here: no import from src/.
 */
export function sideCasesAfter(text) {
  if (text === undefined) {
    if (sideAfterRead) return sideAfterRead;
    try {
      text = readFileSync("src/nodes/sidePacks.js", "utf8");
    } catch {
      text = "";
    }
    sideAfterRead = sideCasesAfter(text);
    return sideAfterRead;
  }
  return Object.fromEntries([...text.matchAll(/\{ id: "(side\d+)"[^\n]*?unlockAfter: "(case\d+)"/g)].map((match) => [match[1], match[2]]));
}

const day = (year, month, date) => Date.UTC(year, month - 1, date);
const DAY_MS = 86_400_000;
const printDay = (time) => new Date(time).toISOString().slice(0, 10);

/** Every date a file's scene clocks print (`clock: "3월 11일 · 주주총회까지 D-9"`), in the file's year. */
export function clockDates(text, year) {
  const dates = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (isComment(line)) continue;
    for (const clock of line.matchAll(/\bclock: "([^"]*)"/g)) {
      const date = clock[1].match(/(\d{1,2})월 (\d{1,2})일/);
      if (date) dates.push({ time: day(year, Number(date[1]), Number(date[2])), line: index + 1, clock: clock[1] });
    }
  }
  return dates;
}

/**
 * F3 X1: each side case's When (docs/canon.md, 「| When | 2025-12-20 (토), …」
 * under 「### 번외 N, … (sideNN)」) falls between the first date the case it
 * follows prints and the first date of the next case, and the side's own
 * first dated clock is that day. A case that prints no date leaves its side of
 * the window open.
 */
export function sideWindowStatements({ canon, sideAfter, caseText, sideText }) {
  const statements = [];
  for (const section of canon.split(/^### /m).slice(1)) {
    const side = section.match(/^[^\n]*\((side\d+)\)/)?.[1];
    const when = section.match(/^\| When \| (\d{4})-(\d{2})-(\d{2})/m);
    const after = side && sideAfter[side];
    if (!side || !when || !after) continue;
    const time = day(Number(when[1]), Number(when[2]), Number(when[3]));
    const first = (caseId) => {
      const text = caseText(caseId);
      const dates = text ? clockDates(text, caseYear(caseId)) : [];
      return dates.length ? Math.min(...dates.map((entry) => entry.time)) : null;
    };
    const from = first(after);
    const to = first(nextCase(after));
    const file = `src/nodes/${side}.js`;
    const found = `When ${printDay(time)}`;
    const window = `${from === null ? "…" : printDay(from)} ~ ${to === null ? "…" : printDay(to)}`;
    statements.push({ id: "side-window", agrees: (from === null || time >= from) && (to === null || time <= to), file: "docs/canon.md", line: 0, found, value: `${side} ${window}`, fact: `${side} is set between ${after} and ${nextCase(after)} (${window})` });
    const own = clockDates(sideText(side) ?? "", Number(when[1]));
    if (own.length) {
      const opening = own[0];
      statements.push({ id: "side-when-clock", agrees: opening.time === time, file, line: opening.line, found: opening.clock, value: printDay(opening.time), fact: `${side}'s first dated clock is its When in docs/canon.md (${printDay(time)})` });
    }
  }
  return statements;
}

/**
 * F3 X1: the day an event is on, as docs/canon.md's calendar gives it, for a
 * clock that counts down to it (「12월 15일 · 인사위원회까지 D-4」). Keyed by
 * the case file and the last word before D-n; the same word is a different
 * day in another case (사건 23's 이사회 is not 사건 43's).
 */
export const EVENT_DATES = [
  { files: caseFiles("case17"), word: "인사위원회", date: "12-19" },
  { files: caseFiles("case18"), word: "기한", date: "12-29" },
  { files: caseFiles("case21"), word: "가동", date: "02-10" },
  { files: caseFiles("case23"), word: "주주총회", date: "03-20" },
  { files: caseFiles("case26"), word: "만기", date: "04-27" },
  { files: caseFiles("case33"), word: "퇴거", date: "07-07" },
  { files: caseFiles("case43"), word: "이사회", date: "09-07" },
  { files: caseFiles("case44"), word: "선고", date: "09-10" },
];
const DATED_COUNTDOWN = /(\d{1,2})월 (\d{1,2})일[^"]*?(?:^|· |\s)([가-힣]+?)(?:까지)? D-(\d+)/;

/**
 * Every clock of `lines` that prints a date and counts down to an event, and
 * whether date + n is the event's day: the canon's (`EVENT_DATES`) where it
 * names one, else the day the file's first such clock gives the same event.
 */
export function* countdownDates(lines, file, years = canonYears(file)) {
  if (!/src\/nodes\/[^/]+\.js$/.test(file) || years.length !== 1) return;
  const firstSeen = new Map();
  for (const { number, line } of lines) {
    for (const clock of line.matchAll(/\bclock: "([^"]*)"/g)) {
      const match = clock[1].match(DATED_COUNTDOWN);
      if (!match) continue;
      const word = match[3];
      const target = day(years[0], Number(match[1]), Number(match[2])) + Number(match[4]) * DAY_MS;
      const canon = EVENT_DATES.find((entry) => entry.word === word && entry.files.test(file));
      const expected = canon ? day(years[0], ...canon.date.split("-").map(Number)) : firstSeen.get(word) ?? target;
      if (!canon && !firstSeen.has(word)) firstSeen.set(word, target);
      yield { agrees: target === expected, file, line: number, found: clock[1], value: `${word} ${printDay(target)}`, fact: `「${word}」 is on ${printDay(expected)}${canon ? " (docs/canon.md)" : " (the file's first clock that counts to it)"}` };
    }
  }
}

// A date written with its weekday: "4월 27일 목요일", "1월 16일 (금)", with or
// without a year in front.
const DATED_WEEKDAY = /(?:(\d{4})년 )?(\d{1,2})월 (\d{1,2})일(?: ?\(([월화수목금토일])\)| ([월화수목금토일])요일)/g;
const WEEKDAYS = "일월화수목금토";
const weekdayOf = (year, month, day) => WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];

/** Every date in the lines of `file` that is written with a weekday, and whether the weekday fits its year. */
function* datedWeekdays(lines, file) {
  for (const { number, line } of lines) {
    for (const match of line.matchAll(DATED_WEEKDAY)) {
      const [, year, month, day] = match;
      const weekday = match[4] ?? match[5];
      const years = year ? [Number(year)] : canonYears(file);
      const agrees = years.some((candidate) => weekdayOf(candidate, Number(month), Number(day)) === weekday);
      yield { agrees, years, file, line: number, found: match[0], value: weekday, actual: years.map((candidate) => `${candidate}: ${weekdayOf(candidate, Number(month), Number(day))}요일`).join(", ") };
    }
  }
}

/*
 * The scene a line belongs to (2026-11-03). A case file says one scene in
 * several places: its body (`id: "c25_firstday"`, text, memo, choices), its
 * setting in `sceneContext` (`c25_firstday: { place, clock, question, lead }`)
 * and, for an opening, a line of `openingCopy` (`c13_start_rush: [title,
 * speaker, text, memo]`). A scene id is a key whose block names a place or a
 * clock; a line is that scene's from the line that names it to the next scene
 * or the next key of the file's top level. A choice's own id is not a scene
 * and leaves its lines with the scene they are in.
 */
const SCENE_KEY = /^\s*([a-z][a-z0-9]*_[a-z0-9_]+): [[{"]/;
const SCENE_FIELD = /^\s*(text|lead|clock|place|question|memo|echo|label|voice): (.*)$/;
const SCENE_SETTING = /^\s*(?:place|clock): |\b(?:place|clock): "/;

/** The scenes of a case file's lines: id -> [{ kind, text, number }], `opening` for an `openingCopy` line. */
export function sceneParts(lines) {
  const ids = new Set();
  for (const [at, { line }] of lines.entries()) {
    const key = line.match(SCENE_KEY)?.[1];
    if (key && (SCENE_SETTING.test(line) || SCENE_SETTING.test(lines[at + 1]?.line ?? ""))) ids.add(key);
  }
  const scenes = new Map();
  const add = (id, kind, text, number) => {
    if (!scenes.has(id)) scenes.set(id, []);
    scenes.get(id).push({ kind, text, number });
  };
  let current = null;
  for (const { line, number } of lines) {
    const body = line.match(/^\s*id: "([^"]+)"/)?.[1];
    const key = line.match(SCENE_KEY)?.[1];
    if (body && ids.has(body)) current = body;
    else if (key && ids.has(key)) {
      current = key;
      if (/: \[/.test(line)) add(key, "opening", line, number);
      if (/: \{ .*\}/.test(line)) for (const [, kind, text] of line.matchAll(/\b(place|clock|lead|question): ("[^"]*")/g)) add(key, kind, text, number);
      continue;
    } else if (/^\s{0,2}[A-Za-z]+: /.test(line)) current = null;
    const field = line.match(SCENE_FIELD);
    if (current && field) add(current, field[1], field[2], number);
  }
  return scenes;
}

// A count of days the way copy writes one, for a D-n beside it.
const DAY_WORDS = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9, 열흘: 10 };
/** How far before a count of days the clock's event has to be named. */
const DAYS_REACH = 24;
const DAYS_AFTER = /(?<![가-힣\d])(하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|(\d+)일) (?:뒤|후)/g;

/**
 * The checks that read a scene whole rather than a line: what its setting says
 * against what its words say. Each yields the statements it read, agreeing or
 * not, so a rule that stops matching anything is told like a fact.
 */
export const SCENE_RULES = [
  {
    id: "dday-days",
    fact: "a scene whose clock counts down to an event (생중계까지 D-6) counts the same days to it in its own words (생중계는 엿새 뒤)",
    // Only a count that names the clock's event just before it: an opening
    // tells what happened days ago in the same words ("나흘 뒤 월요일 아침").
    *read(parts) {
      const events = parts
        .filter((part) => part.kind === "clock")
        .flatMap((part) => [...part.text.matchAll(/([가-힣]+?)(?:까지)? D-(\d+)/g)].map((match) => ({ word: match[1], days: Number(match[2]) })));
      if (events.length === 0) return;
      for (const part of parts) {
        if (!["text", "lead", "opening"].includes(part.kind)) continue;
        for (const match of part.text.matchAll(DAYS_AFTER)) {
          const before = part.text.slice(Math.max(0, match.index - DAYS_REACH), match.index);
          const event = events.find((item) => before.includes(item.word));
          if (!event) continue;
          const days = match[2] ? Number(match[2]) : DAY_WORDS[match[1]];
          yield { agrees: days === event.days, number: part.number, found: match[0], value: `${event.word} D-${event.days} ${days}` };
        }
      }
    },
  },
  {
    id: "floor-move",
    fact: "a card in a scene set on the Nth floor does not go up or down to the Nth floor",
    *read(parts) {
      const floors = parts.filter((part) => part.kind === "place").flatMap((part) => [...part.text.matchAll(/(\d+)층/g)].map((match) => match[1]));
      if (floors.length === 0) return;
      for (const part of parts) {
        if (!["label", "voice"].includes(part.kind)) continue;
        for (const match of part.text.matchAll(/(\d+)층으로 (?:올라|내려)/g)) {
          yield { agrees: !floors.includes(match[1]), number: part.number, found: match[0], value: `${floors.join("/")} ${match[1]}` };
        }
      }
    },
  },
  {
    id: "first-day-clock",
    fact: "the scene of the analyst's first day at KD캐피탈 위험관리부 is dated 4월 9일",
    *read(parts) {
      if (!parts.some((part) => /위험관리부 첫 출근/.test(part.text))) return;
      for (const part of parts) {
        if (part.kind !== "clock") continue;
        for (const match of part.text.matchAll(/(\d{1,2})월 (\d{1,2})일/g)) {
          yield { agrees: `${match[1]} ${match[2]}` === "4 9", number: part.number, found: match[0], value: `${match[1]} ${match[2]}` };
        }
      }
    },
  },
];

/** Every statement the scene rules read in a case file's lines. */
function* sceneStatements(lines, file) {
  if (!/src\/nodes\/[^/]+\.js$/.test(file)) return;
  for (const [scene, parts] of sceneParts(lines)) {
    for (const rule of SCENE_RULES) {
      for (const { number, ...read } of rule.read(parts)) yield { rule, scene, file, line: number, ...read };
    }
  }
}

/**
 * Everything the check reads in `text`: each statement of a canon fact, each
 * date written with a weekday, each scene rule's reading, and the ones among
 * them the canon does not allow. The run needs all of them -- what
 * contradicts, and how much was read at all -- and used to read every file
 * three times over to get them.
 */
export function readCanon(text, file) {
  const normalized = file.replaceAll("\\", "/");
  const lines = copyLines(text);
  const statements = [...canonStatements(lines, normalized)];
  const dates = [...datedWeekdays(lines, normalized)];
  const scenes = [...sceneStatements(lines, normalized)];
  const countdowns = [...countdownDates(lines, normalized)];
  const violations = [];
  for (const { entry, agrees, ...where } of statements) {
    if (!agrees) violations.push({ ...where, id: entry.id, fact: entry.fact });
  }
  for (const { agrees, actual, ...where } of dates) {
    if (!agrees) violations.push({ ...where, id: "weekday", fact: `a date stated with a weekday fits its year (${actual})` });
  }
  for (const { rule, agrees, scene, ...where } of scenes) {
    if (!agrees) violations.push({ ...where, id: rule.id, fact: `${rule.fact} (${scene})` });
  }
  for (const { agrees, fact, ...where } of countdowns) {
    if (!agrees) violations.push({ ...where, id: "countdown-date", fact });
  }
  return { statements, dates, scenes, countdowns, violations };
}

/** Every statement in `text` that gives a canon fact a value the canon does not allow. */
export function findCanonViolations(text, file) {
  return readCanon(text, file).violations;
}

const COPY_FILES = () => [
  ...readdirSync("src/nodes")
    .filter((name) => name.endsWith(".js"))
    .sort()
    .map((name) => `src/nodes/${name}`),
  "src/gameData.js",
  "src/gameDialogue.js",
  "src/gameLogic.js",
  "src/gameCases.js",
  "src/caseCopy.js",
  "src/appCopy.js",
  "src/advancedSystems.js",
  "src/runtimeSystems.js",
  "src/featurePack.js",
  // The KD은행 계좌's name, in the table's words.
  "src/copy/table.js",
  // The English and Japanese copy, for the facts that read it (everyLanguageBut).
  // screens/table.js of each language is in here.
  ...["en", "ja"].flatMap((lang) => [
    `src/locales/${lang}/index.js`,
    ...["nodes", "between", "late", "screens"].flatMap((dir) =>
      readdirSync(`src/locales/${lang}/${dir}`)
        .filter((name) => name.endsWith(".js"))
        .sort()
        .map((name) => `src/locales/${lang}/${dir}/${name}`),
    ),
  ]),
];

const readIfThere = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

function main() {
  const violations = [];
  const seen = new Map(CANON.map((entry) => [entry.id, 0]));
  const sceneSeen = new Map(SCENE_RULES.map((rule) => [rule.id, 0]));
  let countdowns = 0;
  let weekdays = 0;
  for (const file of COPY_FILES()) {
    const read = readCanon(readFileSync(file, "utf8"), file);
    violations.push(...read.violations);
    // A fact nothing states any more is a pattern that has rotted, not a pass.
    for (const { entry } of read.statements) seen.set(entry.id, seen.get(entry.id) + 1);
    for (const { rule } of read.scenes) sceneSeen.set(rule.id, sceneSeen.get(rule.id) + 1);
    weekdays += read.dates.length;
    countdowns += read.countdowns.length;
  }
  const silent = [...CANON.filter((entry) => entry.allow.length > 0 && seen.get(entry.id) === 0), ...SCENE_RULES.filter((rule) => sceneSeen.get(rule.id) === 0)];
  // The same for the calendar: the season prints a weekday beside some two
  // hundred dates, and a pattern that finds none of them has stopped reading.
  if (weekdays === 0) silent.push({ id: "weekday" });
  if (countdowns === 0) silent.push({ id: "countdown-date" });
  // F3 X1: each side case's When against the window of the cases around it.
  const windows = sideWindowStatements({
    canon: readFileSync("docs/canon.md", "utf8"),
    sideAfter: sideCasesAfter(),
    caseText: (caseId) => readIfThere(`src/nodes/${caseId === "final" ? "finalCase" : caseId}.js`),
    sideText: (side) => readIfThere(`src/nodes/${side}.js`),
  });
  for (const { agrees, ...where } of windows) if (!agrees) violations.push(where);
  if (!windows.some((entry) => entry.id === "side-window")) silent.push({ id: "side-window" });

  // `--list` prints what each fact matched, for reading a new pattern's hits.
  if (process.argv.includes("--list")) {
    for (const entry of CANON) console.log(`${String(seen.get(entry.id)).padStart(4)}  ${entry.id}`);
    for (const rule of SCENE_RULES) console.log(`${String(sceneSeen.get(rule.id)).padStart(4)}  ${rule.id} (scene)`);
    console.log(`${String(weekdays).padStart(4)}  weekday`);
  }

  if (violations.length || silent.length) {
    for (const item of violations) {
      console.error(`${item.file}:${item.line} [${item.id}] "${item.found}" -- ${item.fact}`);
    }
    for (const entry of silent) {
      console.error(`[${entry.id}] no copy states this fact any more; the pattern no longer matches how it is written`);
    }
    console.error(`Canon check failed: ${violations.length} contradicting statements, ${silent.length} facts unmatched. See docs/canon.md.`);
    process.exit(1);
  }
  const total = [...seen.values()].reduce((sum, count) => sum + count, 0);
  const scenes = [...sceneSeen.values()].reduce((sum, count) => sum + count, 0);
  console.log(`Canon check passed (${CANON.length} facts, ${total} statements agree; ${weekdays} dates fit the weekday they are written with; ${SCENE_RULES.length} scene rules read ${scenes} statements; ${countdowns} dated countdowns reach their day; ${windows.length} side-case dates sit in their window).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
