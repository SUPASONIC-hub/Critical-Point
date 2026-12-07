# 이벤트 주 운영: 「이번 주의 규칙」

어떤 주에는 그 주에만 서는 규칙이 하나 있습니다(README 「무엇으로 경쟁하나」의 **이번 주의 규칙**). 이 문서는 그
장치가 지금 어떻게 돌아가는지와, 이벤트 주 하나를 **예고 → 진행 → 정리**로 운영하는 절차를 적습니다. 2026-11-05
결정(F7 (1)): 주간 규칙 장치는 그대로 두고, 절차를 문서로 남깁니다.

차례

1. 지금 돌아가는 것
2. 달력
3. 이벤트 주 절차
4. 주중에 바꾸지 않는 것
5. 되돌리기
6. 끝난 뒤 적는 것
7. 참고: 파일 위치

**오늘 어느 칸인지**는 `npm run report:event-week`가 달력만 읽어 한 번에 보여 줍니다(이번 주·다음 주 규칙, 지난주 판
탭이 닫히는 날, 달력의 마지막 줄과 남은 이벤트 주). 달력이 28일 안에 끝나면 다음 격주 자리와 고르기(D-14)·
병합(D-7) 마감을 `주의:` 줄로 알립니다. `-- --at=2026-11-30`처럼 날짜(KST)를 주면 그날로 미리 봅니다. DB와
네트워크는 쓰지 않고 판의 숫자·점수도 건드리지 않습니다. 매일 밤 Verify Ranking 요약(과 그 artifact)의 끝에도 같은
줄이 붙습니다(`.github/workflows/verify-ranking.yml`의 「Add the event week line」, 실패해도 실행은 실패하지 않음).
**알람 메일**(N48, 2026-11-19): 그 `주의:` 줄은 28일 동안 매일 뜨므로, 메일은 세 날에만 갑니다 -- 달력이 28일 안에
처음 들어온 날, 다음 격주 자리의 고르기 마감(D-14), 병합 마감(D-7). 그날 Funnel(22:10 KST) 예약 실행이 「Fail on an
event week deadline」으로 실패해 예산 80% 알람과 같은 실패 메일이 옵니다. `npm run report:event-week -- --alarm
--at=2027-06-21`로 그날 울릴지 미리 봅니다(아무것도 안 찍히면 안 울림).

---

## 1. 지금 돌아가는 것

**한 주 = 한 규칙.** 주는 한국 시간 월요일 0시부터 일요일 24시까지의 ISO 주(`2026-W47` 꼴,
`src/gauntlet/weeklyCalendar.js`의 `isoWeekKey`)입니다. 시즌은 **시작한 주의 규칙**을 끝까지 지니고(`newGame`
때 `weekRule` 도장, `src/state/runState.js`), 주가 바뀌어도 그 시즌 안에서는 바뀌지 않습니다.

**규칙 목록(카탈로그)** -- `src/gauntlet/weeklyRules.js`의 `WEEK_RULE_CATALOGUE`. 규칙이 움직일 수 있는 것은
둘뿐입니다.

| 규칙 id | 라벨 | 무엇을 움직이나 |
| --- | --- | --- |
| `near-wall` | NEAR WALL | 벽 띠를 열기 2만큼 앞당김(`wallShift`; 2026-W50 전에 시작한 시즌과 사건 11은 4, 아래 「벽 당기는 두 규칙의 둘째 판」) |
| `heavy-fracture` | HEAVY FRACTURE | FRACTURE 청구 1.75배(`fractureRate`) |
| `short-clock` | SHORT CLOCK | 판마다 8초 짧고 칩 1.25배(`secondsShift`, `chipsFactor`). 판 규칙 7부터 LOCK 한 번이 시계 1.15배(`LOCK_DRAG`, 판의 `lockDrag`) |
| `crisis-week` | CRISIS WEEK | 벽 띠 열기 2 앞당김(2026-W49 시즌과 사건 16은 3) + 칩 1.2배(`wallShift`, `chipsFactor`). B10 위기 주간, 첫 주 2026-W49(마이그레이션 20261116000000, 11-13 사용자 「전부 1」) |
| `audit-cascade` | AUDIT & CASCADE | W47 시험 주의 줄. 감사·연쇄는 RULES_MARK 3부터 판의 규칙(`tableUnlocks.js`)이라 이 규칙이 켜는 장치는 이제 없습니다. 달력과 서버 `weekly_rules`가 이 id를 들고 있고 그 주에 시작한 시즌이 도장을 지니므로 카탈로그에 남깁니다 |
| `idle-erosion` | IDLE MONEY | 장치 `erosion`: 사건이 닫힐 때마다 그 사건 내내 금고에 있던 돈의 2%가 사라짐(`IDLE_EROSION_PERCENT`, 판의 숫자는 그대로). B4 「가만히 있으면 돈의 가치가 줄어듦」. 2027-W19 한 주(마이그레이션 20261121000000, 11-16 병합) |
| `market-shock` | MARKET SHOCK | 장치 `shock`: 사건마다 한 번, 4번째 판(`MARKET_SHOCK_BOARD` 3, 0부터)에 벽 띠 열기 4 앞당김(`MARKET_SHOCK_WALL`) + 그때까지 쌓은 판돈이 판의 시드로 최대 ±20%(`MARKET_SHOCK_WOBBLE`) 흔들림. 판 규칙 SHOCK으로 미리 알림. 금융 소재 기획 c2. 2027-W25 한 주(마이그레이션 20261121000000, 11-16 병합) |

- 숫자는 `normalizeSchema`가 가두는 값(벽, FRACTURE, 봉인, 시계, 칩)만 움직이고, 판 위에 덮어 쓸 뿐 판의 표를
  고치지 않습니다(D4). 장치는 허용 목록(`WEEK_RULE_DEVICES`, 지금은 `erosion`·`shock`)에 있는 것만 켤 수 있습니다.
  감사·연쇄는 판의 규칙이 되어 목록에서 빠졌습니다. `tests/unit/weekly-rules.test.mjs`가 둘 다 지킵니다.
- 판 규칙 7(2026-11-25)의 LOCK 시계 1.15배(G18)는 카탈로그의 숫자가 아니라 판에 붙는 표시(`lockDrag`)입니다.
  `getWeekBoard`가 `LOCK_DRAG_RULES`(`short-clock`, `hearing`)의 판에 붙이므로, SHORT CLOCK 주의 시즌과 사건 09,
  7막 청문회에서 섭니다. 같은 판 규칙 7의 첫 조회 사다리(G13)와 도구 겹침 상한 ×1.6(G11c)은 주간 규칙 시즌에도
  그대로 서고, 8막 서명란의 값(G16)은 막 비틀기라 주간 규칙 시즌의 판에는 서지 않습니다(18-a: 서명란은 묻되 무게만,
  아래 「주간 규칙 시즌의 8막 서명」). 주간 안내 페이지의 SHORT CLOCK
  문장은 `{lockDrag}` 빈칸으로 같은 상수를 읽습니다(`scripts/content-pages/weekly-text.mjs`).
- 판 규칙 8~11(2026-11-25~27)도 카탈로그가 아니라 판의 규칙이라 주간 규칙 시즌에도 그대로 섭니다. 8의 여는 판돈
  (G23, 사건 08~42 첫 판 전의 「크게 연다」)은 주간 규칙과 상관없이 묻고(`asksOpening`, 이야기 모드와 다시 하는 사건만
  묻지 않음), 크게 열면 칩 ×1.2가 주간 규칙의 칩 배수와 함께 섭니다. 11의 유지비(G38)와 ×32에서 열리는 기록(G39)도
  주간 규칙 시즌에 그대로 섭니다. 판 규칙 16(2026-11-30)의 자세 숫자(STEADY LINE 벽 2·식힘 12, STRIKE 뜨거운 상한 ×1.6,
  EXPOSED HAND ×1.35)와 ENCORE ×1.12도 판의 규칙이라 주간 규칙 시즌에 그대로 서고, 카탈로그 숫자는 바뀌지 않았습니다.
- 결말의 붕괴 셋째 문(판 규칙 30, 시즌 BUST 비율만으로 SYSTEM COLLAPSE)은 주간 규칙이 도장 찍힌 시즌에서 더
  높습니다(`RECKLESS_BUST_RATE_WEEK`, 평소 주는 `RECKLESS_BUST_RATE_THIRTY` 0.40; 12-03 결정 Q16-2c (1)). 주간
  규칙이 사건 규칙을 대신하고 벽을 당겨, 평소 문으로는 결말 최저가 5%를 밑돌았기 때문입니다. 시즌의 사건 행
  (`gauntlet.weekRule`)으로 읽으므로 규칙 id가 무엇이든 같은 값이고, 보고서의 붕괴 줄은 그 시즌이 읽은 문을 찍습니다.
- **벽 당기는 두 규칙의 둘째 판** (17-a, 2026-12-04 결정 Q17-1b (1)): NEAR WALL 4 → **2**, CRISIS WEEK 3 → **2**, 그리고 그
  시즌의 붕괴 피해 문 13 → **14**(`ENDING_GATES.collapseHarmWallWeek`, `seasonStanding.harmGateFor`). 시즌은 규칙 id만
  들고 숫자는 배포된 클라이언트가 읽으므로(4장), 숫자를 그 자리에서 바꾸면 이미 도장 찍힌 시즌과 진행 중인 주의 판이
  섞입니다. 그래서 **시즌이 어느 판의 숫자를 받았는지 도장으로 듭니다**: 2026-W50 월요일 0시(KST, `WALL_WEEK_FROM`)
  뒤에 이 두 규칙으로 시작한 시즌만 `weekEdition: 2`를 받고(`weekEditionAt`, `runState.js`), 사건 행마다 실립니다
  (`createRunSummary`). 도장이 없는 시즌(W46·W49에 시작한 시즌)은 끝까지 4·3과 문 13이고, 평소 시즌의 사건 11·16도
  4·3 그대로입니다(`WALL_WEEK_FIRST`). 시작 화면의 주 줄은 그 주의 날짜로, 브리핑 패널은 시즌의 도장으로 숫자를
  고릅니다. 서버 `weekly_rules`는 주와 id만 들어 마이그레이션이 없고, 판 규칙 표시(RULES_MARK)도 그대로입니다.
  다음에 주간 규칙의 숫자를 바꿀 때도 같은 방법(새 판 번호 + 시작 주)을 씁니다.
- **주간 규칙 시즌의 8막 서명** (18-a, 2026-12-04 결정 Q18-a (1) 「무게만」): 셋째 판. 2026-W51 월요일 0시(KST,
  2026-12-14, `WEEK_SIGN_FROM`) 뒤에 **어느 주간 규칙으로든** 시작한 시즌은 `weekEdition: 3`(`WEEK_SIGN_EDITION`)을
  받고, 사건 44·46·48·49가 서명란을 묻습니다(`caseRuleFor`가 그 시즌에 8막 서명만 냄). 판은 주간 규칙 그대로라
  이름만·조건의 칩과 벽은 서지 않고(`readTableBoard`가 주간 규칙을 먼저 읽음), 고른 방식만 사건 행(`signed`)에 실려
  결말의 셈(판 규칙 33, 이름만 4번·조건 4번에 ±6; 판 규칙 36부터 3번에 ±3, 골라야 첫 판이 열림)에 듭니다. 서명란의 벽 줄 자리에는 「판은 그 규칙 그대로」 줄이
  나옵니다(`edge.js` `signWeek`). 판 번호는 쌓입니다: 벽 당기는 두 규칙의 3은 둘째 판의 숫자(벽 2, 피해 문 14)에
  서명을 더한 것이고(`playsWallWeek`는 2 이상), 다른 규칙의 3은 서명뿐입니다. 2는 벽 당기는 두 규칙에만 찍히고
  서명이 없습니다. 2026-W50까지 시작한 시즌(도장 없음 또는 2)은 끝까지 서명란이 없습니다. 둘째 판과 같은 값·같은
  주로 넣으려 했으나 W50 시작 전에 운영에 닿지 못해 번호와 주를 하나씩 미뤘습니다. 마이그레이션·판 규칙 표시 없음.
- 규칙의 말(제목·본문·이야기 속 한 줄 `world`)은 `src/copy/weekRules.js`, 시작 화면·순위 화면의 줄과 상자 문구는
  `src/copy/weekRule.js`이고, 영어·일본어는 `src/locales/<lang>/screens/weekRules.js`·`weekRule.js`에 같은
  키로 있습니다. 숫자는 `{shift}` 같은 빈칸으로 들어가 상수 하나를 고치면 세 언어가 따라옵니다.

**달력** -- `src/gauntlet/weeklyCalendar.js`의 `MERGED_WEEKS`: `{ week, id, added }` 한 줄이 한 주입니다.
`added`는 그 줄을 **병합한 날**이고, 유닛 테스트가 「주 시작 7일 전(`WEEKLY_NOTICE_DAYS`)에 병합됐는가」를 이
날짜로 잽니다. 그래서 **알린 날 = 병합한 날**입니다. 서버는 같은 달력을 `public.weekly_rules` 표로 들고 있고
(`supabase/migrations/20261021000000_weekly_rule_event.sql`과 그 뒤의 달력 마이그레이션들), `check:grants`가
PGlite로 마이그레이션을 다시 돌려 두 달력이 같은지 봅니다.

**누가 규칙을 켜나** -- `pickSeasonWeekRule`(`weeklyRules.js`). 이야기 모드는 없음. 이 기기의 **첫 시즌은
규칙 없이** 시작하고 「이번 주의 규칙으로 시작(이번 주 순위로)」 상자를 체크해야 켜집니다(E-8). 시즌을 하나라도
끝낸 기기는 켜진 채 시작하고 「이번 주의 규칙 없이 시작(평소 순위로)」 상자로 끕니다(결정 27). 두 상자는
기기 설정으로 남습니다(`src/state/weeklyRuleChoice.js`).

**사건 규칙과 막 비틀기** (N26, G5, 2026-11-20 판 규칙 5) -- 주간 규칙과 같은 카탈로그를 사건 하나에만 쓰는 「이번
사건만」 규칙이 있습니다(`gauntlet/caseRules.js`, 11-20 묶음): 사건 09 SHORT CLOCK, 11 NEAR WALL, 14 HEAVY FRACTURE, 16 CRISIS
WEEK. 판 규칙 5부터는 3·5·7막의 막 비틀기(`gauntlet/actTwists.js`: 합병, 흩어진 자리, 청문회)도 같은 틀로 섭니다.
사건 14·16은 사건 규칙이 막 비틀기보다 먼저입니다. **주간 규칙이 도장 찍힌 시즌과 이야기 모드에는 둘 다 없습니다**
(`caseRuleFor`; 18-a부터 셋째 판 도장의 주간 규칙 시즌에는 8막 서명란의 무게만 남습니다). 그래서 이벤트 주 순위는 주간 규칙만으로 겨루고, 이벤트 주를 고를 때 막 비틀기와 겹칠 걱정은 하지
않아도 됩니다. 패널은 주간 규칙과 같은 `WeekRulePanel`에 「이번 사건만 · 이 사건이 닫힐 때까지」 머리로 나옵니다.

판 규칙 6(2026-11-23)부터는 1·2·4·6·8막도 막 비틀기가 섭니다: 사건 04~06 떠넘겨진 손실, 10 뒤늦은 청구서, 20·22·23
학습된 벽, 32~35 진술 고정, 44·46·48·49 실명 서명. 이 다섯은 판의 숫자만이 아니라 판이 닫힐 때 무언가를 읽는
「장치」라(`actTwistFor`, `twistHasDevice`), 엔진은 판의 rules로 막 비틀기를 읽고(`getCaseTwist`) 다시보기와 서버
재검사도 같은 값을 봅니다. 주간 규칙과의 관계는 위와 같습니다: 주간 규칙 시즌과 이야기 모드에는 없고, 8막의 서명란
(`SignAsk`)도 나오지 않습니다.
그래서 판 규칙 33(서명 횟수가 마지막 답에 싣는 무게)과 34(지난 결말이 정하는 비틀기 자리)도 주간 규칙 시즌에서는 쉽니다:
막 비틀기를 나누지 않으니(`caseRules.js` `caseRuleFor`) 사건 요약에 `signed`가 실리지 않고, 옮길 비틀기도 없습니다.
판 규칙 9(2026-11-25)부터 NEW GAME+ 시즌은 비틀기의 자리를 섞습니다(G36, `getTwistShuffle`): 3·5·7막, 1·2막, 4·6막
묶음 안에서만 옮기고 8막 서명은 그대로이며, 사건 번호는 자리를 따릅니다(2막으로 옮긴 비틀기는 사건 10에만).

**화면** --

- 시작 화면 한 줄(`src/components/WeeklyRuleNotice.jsx` → `WeeklyRuleViews.jsx` → `gauntlet/weeklyRuleLine.js`):
  이번 주 규칙이 있으면 그 줄, 다음 주에도 있으면 그 뒤에 「다음 주의 규칙은 …, 다음 월요일 0시부터.」, 이번
  주에 없고 다음 주에 있으면 「다음 주의 규칙」 예고 줄. 둘 다 없는 주에는 문구 조각 자체를 받지 않습니다.
- 사건을 여는 쪽(브리핑) 아래 패널(`src/gauntlet/WeekRulePanel.jsx`, 어느 쪽에 붙는지는 `tableStaging.js`의
  `getBriefingWeekRuleId`): 시즌이 도장 찍은 규칙을 이야기 속 한 줄과 함께 찍고, 읽기 시계가 그 줄도 셉니다.
- 순위 화면(`src/screens/RankingScreen.jsx`의 `WeeklyRuleNotice view="boards"`): 평소 순위 옆에 **이번 주 규칙의
  판**, 그리고 지난주에 규칙이 있었으면 **「지난주의 규칙 · …」 판**이 그다음 한 주 동안 더 보입니다(#409,
  `weekBoardsAt`). 판은 `src/state/useLeaderboard.js`의 `selectLeaderboardWeek`로 고릅니다.

**순위는 주마다 따로** -- 서버가 가릅니다. 클라이언트의 시계는 믿지 않고, `ranking_run_week`가 그 런의 **첫
사건 행이 서버에 도착한 시각**의 주를 읽어 `weekly_rules`에 그 주의 그 규칙이 있을 때만 받습니다(없으면 400으로
거절, 결정 29: 월요일 0시 뒤 유예 없음). 규칙 없는 시즌은 `week`가 비어 평소 순위, 규칙 있는 시즌은
`public_rankings.week`에 주 키가 붙어 그 주의 판입니다. 하루 두 번 기기 제한은 두 판이 함께 씁니다(결정 30).

**테스트와 시계** -- 달력이 있는 화면은 월요일마다 스스로 깨지는 기준 화면이라, 테스트 빌드는 시계를 고정합니다
(`src/state/weeklyClock.js`: `.env.e2e`의 `VITE_WEEKLY_RULE_CLOCK`과 Node의 `E2E_WEEKLY_RULE_CLOCK`, 둘 다
규칙 없는 주 `2026-01-07`). 이벤트 주를 보는 e2e는 `tests/weekly-rule.spec.js` 하나뿐이고
`__weeklyRuleClock`으로 달력의 첫 항목(`WEEKLY_RULES[0]`, 지금 W46)의 주로 시계를 옮겨 시작 화면 줄·브리핑
패널·가까운 벽·순위 판 둘을 봅니다. 개발 서버에서는 `?week=<규칙 id>`로 아무 규칙이나 이번 주로 켜 볼 수
있고, 릴리스 빌드에는 그 스위치가 없습니다.

**시험 주(W47) 전용** -- `.github/workflows/test-week.yml`이 매일 23:40 KST에 운영 DB를 읽어 그 주 시즌이
감사·연쇄 장치에서 무엇을 했는지 Job Summary에 적습니다(`scripts/report-test-week.mjs`, 집계만, 행은 남기지
않음). 요약 마지막 열은 봇 기준값으로, `AUDIT_WEEK=1 CASCADE_WEEK=1 node scripts/check-endings.mjs --report`의
세 줄을 저장소 변수 `TEST_WEEK_SIM_LINES`(또는 수동 실행의 `sim` 입력)에 넣으면 그 값을 씁니다. 11-04에 다시
재 보니 스크립트 안의 10-21 값과 같아 변수는 비워 둡니다. 다른 주를 읽으려면 수동 실행의 `week`·`rule` 입력을
씁니다. `npm run verify:ranking`(`scripts/verify-ranking-rows.mjs --weeks=2026-W47,2026-W46`)은 평소 판과
지정한 주의 판을 함께 다시 계산합니다.

---

## 2. 달력

`MERGED_WEEKS`와 `weekly_rules`가 같은 줄을 듭니다(2026-11-16 기준). 이 표는 `tests/unit/event-week-doc.test.mjs`가
`MERGED_WEEKS`와 한 줄씩 대조하므로, 달력 줄을 더하는 PR은 이 표도 같이 고쳐야 `npm test`를 통과합니다.

| 주 | 날짜 | 규칙 | 병합일 |
| --- | --- | --- | --- |
| 2026-W46 | 11-09 ~ 11-15 | `near-wall` | 10-16 |
| 2026-W47 | 11-16 ~ 11-22 | `audit-cascade` (시험 주) | 10-22 |
| 2026-W48 | 11-23 ~ 11-29 | `heavy-fracture` | 10-23 |
| 2026-W49 | 11-30 ~ 12-06 | `crisis-week` (B10 위기 주간) | 11-13 |
| 2026-W50 | 12-07 ~ 12-13 | `short-clock` | 10-23 |
| 2026-W52 | 12-21 ~ 12-27 | `near-wall` | 10-23 |
| 2027-W01 | 01-04 ~ 01-10 | `heavy-fracture` | 10-23 |
| 2027-W03 | 01-18 ~ 01-24 | `short-clock` | 10-23 |
| 2027-W05 | 02-01 ~ 02-07 | `near-wall` | 11-12 |
| 2027-W07 | 02-15 ~ 02-21 | `heavy-fracture` | 11-12 |
| 2027-W09 | 03-01 ~ 03-07 | `short-clock` | 11-12 |
| 2027-W11 | 03-15 ~ 03-21 | `near-wall` | 11-12 |
| 2027-W13 | 03-29 ~ 04-04 | `heavy-fracture` | 11-12 |
| 2027-W15 | 04-12 ~ 04-18 | `short-clock` | 11-12 |
| 2027-W17 | 04-26 ~ 05-02 | `near-wall` | 11-16 |
| 2027-W19 | 05-10 ~ 05-16 | `idle-erosion` (B4 IDLE MONEY) | 11-16 |
| 2027-W21 | 05-24 ~ 05-30 | `heavy-fracture` | 11-16 |
| 2027-W23 | 06-07 ~ 06-13 | `short-clock` | 11-16 |
| 2027-W25 | 06-21 ~ 06-27 | `market-shock` (c2 MARKET SHOCK) | 11-16 |

대체로 격주입니다(2026년은 W53이 있어 2027-W01은 12-28 주 다음). W49의 위기 주간은 W48·W50 사이에 끼운 주라
W48~W50이 세 주 이어집니다. W17~W25는 세 규칙의 차례를 이어 가되, 장치 규칙 둘(IDLE MONEY, MARKET SHOCK)이
그 격주 자리를 하나씩 받아 다른 규칙 주와 붙지 않습니다(W19·W25, 6주 간격). W26은 평범한 주입니다.
사이의 주는 규칙 없는 평범한 주이고,
그 주의 시작 화면은 다음 주 예고만 보입니다.

---

## 3. 이벤트 주 절차

### 3-1. 고르기 (D-14 이전)

- 카탈로그의 규칙 id 하나를 고릅니다. **새 규칙**을 만들려면 `WEEK_RULE_CATALOGUE`에 항목, `src/copy/weekRules.js`
  와 영어·일본어 `screens/weekRules.js`에 제목·본문·`world` 한 줄, 그리고 유닛 테스트가 요구하는 범위
  (`normalizeSchema`가 가두는 숫자이거나 허용된 장치, id 32자 이하 `[a-z0-9-]`)를 지킵니다. 새 규칙은 달력에
  올리기 **전에** 먼저 병합해 운영에 배포돼 있어야 합니다. 배포된 카탈로그가 모르는 id는 「규칙 없음」으로
  읽히기 때문입니다.
- 이야기 속 한 줄(`world`)은 「이번 주 그룹은 …했다」 꼴로, 판이 느끼는 것을 말합니다. 쉬운 말 규칙은 사건과 같습니다.

### 3-2. 달력에 올리기 (늦어도 D-7, 월요일 0시 KST 기준 7일 전까지 병합)

한 PR에 둘을 같이 넣습니다.

1. `src/gauntlet/weeklyCalendar.js`의 `MERGED_WEEKS`에 `{ week: "2027-W17", id: "near-wall", added: "<병합일>" }`.
   `added`는 **실제로 병합하는 날**로 씁니다. 날짜가 밀리면 줄을 고쳐서 다시 올립니다. 유닛 테스트가 7일을
   재므로 늦은 줄은 `npm test`에서 떨어집니다.
2. `supabase/migrations/<main의 마지막 마이그레이션 뒤 날짜>_weekly_rule_calendar_<주>.sql`:
   `insert into public.weekly_rules (week, rule_id) values (...) on conflict (week) do update set rule_id = excluded.rule_id;`
   (20261023010000 파일의 꼴). 마이그레이션이 든 PR은 병합하면 1분 안에 운영 DB에 적용되므로 **병합 직전에
   우리에게 따로 묻습니다.** 아직 시작하지 않은 주의 줄이라 적용 순간에 판정받는 런은 없습니다.
3. `npm run check:grants`(두 달력 비교), `npm test`(`weekly-rules.test.mjs`), `npm run check:changed`.
4. README 「이번 주의 규칙」 문단의 주 목록과 이 문서 2장의 표를 맞춥니다. 2장의 표는 `event-week-doc.test.mjs`가
   달력과 대조하고, README 문단은 손으로 봅니다.

### 3-3. 알리기

- **게임 안은 저절로**: 병합되면 그 전 주 월요일 0시부터 시작 화면에 「다음 주의 규칙 …, 월요일 0시부터.」가
  세 언어로 붙습니다(`weekHasNews`가 +7일을 봅니다). 정적 쪽(`/about.html`·`/faq.html`·`/contact.html`,
  `scripts/site-pages.mjs`)은 「어떤 주에는 이번 주의 규칙이 열린다」는 한 문장만 있고 **주별 공지는 싣지
  않습니다.** 정적 페이지는 빌드 때 찍히는 글이라 주마다 바꾸면 매주 배포가 생기기 때문입니다.
- **확인**: 예고가 붙는 월요일에 운영 시작 화면을 세 언어로 봅니다. 11-04에 만든 로컬 점검 스크립트
  `.claude/check-week-notice.mjs`(저장소 밖)가 ko/en/ja 줄을 글자까지 비교합니다. 없으면 브라우저로 `/`, `/en/`,
  `/ja/`를 열어 줄 끝 문구를 봅니다.
- **게임 밖**(카톡 방, 테스터 안내문)은 우리가 보냅니다. 초안의 꼴은 `cp-archive/메모-20261104/w47-tester-notice-1104.md`
  (저장소 밖)입니다. 안내문의 숫자·문구는 `src/copy/weekRules.js`에서 그대로 옮기고, 병합이 안 된 PR의 줄은 뺍니다.

### 3-4. 진행 중 (월요일 0시 ~ 일요일 24시)

- 순위판은 따로 쌓이고 평소 판은 그대로입니다. 할 일은 보는 것뿐입니다: Verify Ranking 정기 실행(23:55 KST)의
  요약에서 그 주 판의 런이 `not checked`로 빠지지 않는지, `differs`/`mismatch` 줄이 0인지. 시험 주면 Test Week
  요약도 매일 봅니다.
- 월요일 0시 직후에 끝난 시즌은 **지난주 판**에 남습니다(첫 사건 행의 주). 순위 화면에 그 판 탭이 한 주 더
  보입니다(#409).
- 다른 작업의 배포는 평소대로 해도 됩니다. 단, 4장의 것은 건드리지 않습니다. W47 시험 주처럼 **동결**을 정한
  주는 그 주의 확인표(`cp-archive/메모-20261104/W47-runup-checklist.md` 꼴)를 따릅니다.

---

## 4. 주중에 바꾸지 않는 것

| 바꾸지 않는 것 | 왜 |
| --- | --- |
| 진행 중인 주의 달력 줄(`MERGED_WEEKS`, `weekly_rules`) | 서버가 첫 사건 행의 주와 도장을 이 표로 대조합니다. 줄을 지우거나 id를 바꾸면 이미 도장 찍힌 시즌의 순위 행이 400으로 거절됩니다 |
| 그 규칙의 숫자(`NEAR_WALL_SHIFT` 등)와 장치 목록 | 시즌은 규칙 **id**만 들고 숫자는 배포된 클라이언트가 읽으므로, 주중에 바꾸면 같은 판에 다른 규칙으로 친 시즌이 섞입니다. `verify:ranking`이 점수를 다시 계산해 `score mismatch`로 잡습니다. 숫자를 바꿔야 하면 그 자리에서 고치지 않고 **다음 주부터 서는 새 판**으로 넣습니다(1장 「벽 당기는 두 규칙의 둘째 판」: 시즌 도장 `weekEdition`, 시작 주 `WALL_WEEK_FROM`) |
| 판의 점수에 닿는 규칙(`tableRules.js`, 장치 `auditRisk.js`·`cascadeRisk.js`, 결말 판정) | 위와 같은 이유. 다음 주 월요일 0시 뒤, 지난주 판 탭이 닫힌 뒤에 넣습니다 |
| 랭킹 비우기 마이그레이션, `ranking_run_week`·`public_rankings`를 고치는 마이그레이션 | 병합 1분 안에 적용되고 진행 중인 판을 건드립니다. 원래 병합 직전에 묻는 것들입니다 |
| 테스트 시계 고정값(`E2E_WEEKLY_RULE_CLOCK`, `.env.e2e`) | 바꾸면 main의 기준 화면과 e2e가 그 주에 깨집니다. 고정값은 규칙 없는 주여야 하고 유닛 테스트가 봅니다 |
| 규칙의 말(`weekRules.js`, 세 언어) | 바꿔도 점수는 그대로지만, 안내문과 화면이 달라져 참가자가 혼란스럽습니다. 오타는 다음 주에 |

---

## 5. 되돌리기

- **주가 시작되기 전**: 달력 줄을 지우는 PR 하나에 `delete from public.weekly_rules where week = '…';` 마이그레이션을
  같이 넣습니다(둘 다 지워야 `check:grants`와 유닛 테스트가 맞습니다). 그 주는 평범한 주가 되고, 시작 화면의 예고
  줄은 배포와 함께 사라집니다. 이미 안내문을 보냈으면 취소 안내도 같이 보냅니다.
- **주중에 클라이언트가 잘못됐을 때**: 달력은 두고 **클라이언트만** 되돌립니다(README 「수동 배포와 롤백」,
  Render의 이전 빌드로). 되돌린 빌드도 같은 카탈로그를 알고 있어야 하니, 그 규칙을 처음 넣은 배포보다 앞으로는
  가지 않습니다.
- **주중에 주 자체를 취소해야 할 때**: 달력 줄과 서버 줄을 함께 지우면 그 주에 도장 찍고 아직 끝내지 않은
  시즌은 순위에 오르지 못합니다(400). 그 손실을 받아들일지 우리가 정합니다. 대신 판은 비우지 않습니다 --
  `public_rankings`의 행은 주 키와 함께 남아 있어 다시 읽을 수 있습니다.
- 어느 경우든 `?week=` 스위치나 시계 고정값으로 운영 화면을 「고치지」 않습니다. 릴리스 빌드에는 그 스위치가
  없습니다.

---

## 6. 끝난 뒤 적는 것

다음 주 월요일에 우리가 적습니다.

1. **`docs/history.md`** 날짜 표에 한 줄: 그 주의 규칙, 판에 오른 시즌 수(Verify Ranking·Test Week 요약의 집계만,
   개인 행은 옮기지 않음), 거절(`differs`·`mismatch`)이 있었는지, 바꾸기로 한 것.
2. **`docs/work-status.md`**: 규칙의 숫자나 장치를 바꾸기로 했으면 그 결정과 다음 반영 PR을 「Still open」에.
   시험 주(W47)의 결과로 감사·연쇄가 판의 규칙이 되면 `weeklyRules.js`의 상수가 `tableRules.js`로 옮겨 가는
   일도 여기 적습니다(그 파일 주석이 그렇게 예고합니다).
3. **HANDOFF**(저장소 밖, 날짜별 `cp-archive/메모-<날짜>/HANDOFF-<날짜>.md`): 요약 파일을 받은 곳
   (`gh run download … -n verify-ranking-summary`), 다음 이벤트 주의 병합 마감(D-7), 지난주 판 탭이 닫히는 날.
4. **README** 「이번 주의 규칙」 문단: 지난 주의 서술을 지우고 다음 주들만 남깁니다(문단은 날짜를 그대로 두는
   기록이 아니라 지금 참인 것만 적는 곳입니다).
5. 다음 달력 줄이 D-7 안에 있는지 봅니다(`npm run report:event-week`의 「남은 이벤트 주」·`주의:` 줄). 비어 있으면
   3-2로 돌아갑니다.

---

## 7. 참고: 파일 위치

| 무엇 | 파일 |
| --- | --- |
| 달력, 주 계산, 개발 스위치 `?week=` | `src/gauntlet/weeklyCalendar.js` (`MERGED_WEEKS`, `isoWeekKey`, `weekHasNews`) |
| 카탈로그, 상수, 시즌이 규칙을 고르는 법, 순위 판 목록 | `src/gauntlet/weeklyRules.js` (`WEEK_RULE_CATALOGUE`, `pickSeasonWeekRule`, `weekBoardsAt`, `weekRuleOverlay`) |
| 규칙의 말(세 언어) | `src/copy/weekRules.js`, `src/locales/en/screens/weekRules.js`, `src/locales/ja/screens/weekRules.js` |
| 시작 화면 줄·상자, 순위 판 탭 문구 | `src/copy/weekRule.js`, `src/gauntlet/weeklyRuleLine.js`, `src/components/WeeklyRuleNotice.jsx`, `src/components/WeeklyRuleViews.jsx` |
| 브리핑 아래 패널 | `src/gauntlet/WeekRulePanel.jsx`, `src/gauntlet/tableStaging.js` (`getBriefingWeekRuleId`) |
| 기기의 상자 둘, 시즌의 도장 | `src/state/weeklyRuleChoice.js`, `src/state/runState.js` |
| 테스트 시계 | `src/state/weeklyClock.js`, `.env.e2e` |
| 순위 판 고르기 | `src/state/useLeaderboard.js`, `src/screens/RankingScreen.jsx` |
| 서버 달력·주 판정·`public_rankings.week` | `supabase/migrations/20261021000000_weekly_rule_event.sql`, `20261021010000_weekly_rule_w44_test_week.sql`, `20261022010000_test_week_to_w47.sql`, `20261023010000_weekly_rule_calendar_w48_w03.sql`, `20261115000000_weekly_rule_calendar_w05_w15.sql`, `20261116000000_weekly_rule_crisis_week.sql`, `20261121000000_weekly_rule_calendar_w17_w26.sql` |
| 달력 비교, 주 판 재계산 | `scripts/check-grants.mjs` (`check:grants`), `scripts/verify-ranking-rows.mjs` (`verify:ranking`) |
| 오늘의 이벤트 주 칸(달력만 읽음) | `scripts/report-event-week.mjs` (`report:event-week`) |
| 시험 주 보고 | `.github/workflows/test-week.yml`, `scripts/report-test-week.mjs`, 저장소 변수 `TEST_WEEK_SIM_LINES` |
| 테스트 | `tests/unit/weekly-rules.test.mjs`, `tests/unit/event-week-doc.test.mjs`, `tests/unit/report-event-week.test.mjs`, `tests/unit/report-test-week.test.mjs`, `tests/unit/verify-ranking-weekly.test.mjs`, `tests/weekly-rule.spec.js` |

---

## 8. 주 1회 알림 (Web Push, N25)

규칙이 있는 주의 **월요일 08:00 KST**(12:00에 한 번 더, 못 보낸 것만)에 알림을 켠 기기로 그 주의 규칙을 한 번
보냅니다. 규칙 없는 주는 보내지 않습니다. 기본은 꺼짐이고, 홈 화면에 추가한 앱의 편의 설정 맨 아래에서 켭니다
(iOS 16.4 이상 포함). 서버에 남는 것은 브라우저의 구독 주소(endpoint)와 키 둘, 언어뿐이고, 끄면 지웁니다.
달력은 2장의 `MERGED_WEEKS` 그대로라, 달력에 주를 올리면 알림도 따라옵니다.

**VAPID 키 만들기** (한 번, 아무 PC에서):

```bash
npx web-push generate-vapid-keys
```

나온 Public Key와 Private Key를 아래 네 곳에 넣습니다. **Private Key는 GitHub Secrets에만** 둡니다.

| 어디 | 이름 | 값 |
| --- | --- | --- |
| Render 대시보드 → 서비스 → Environment | `VITE_VAPID_PUBLIC_KEY` | Public Key (넣은 뒤 다시 배포해야 빌드에 들어감) |
| GitHub → Settings → Secrets → Actions | `VAPID_PUBLIC_KEY` | Public Key (Render와 같은 값) |
| 〃 | `VAPID_PRIVATE_KEY` | Private Key |
| 〃 | `VAPID_SUBJECT` | `mailto:` + 지원 메일 주소 |

`VITE_VAPID_PUBLIC_KEY`가 없는 빌드에서는 스위치가 보이지 않습니다. 키를 바꾸면 이미 켠 기기의 구독은 모두
무효가 되므로(410으로 지워짐) 바꾸지 않습니다. DB 접근은 Funnel·Board Reports와 같은 `SUPABASE_ACCESS_TOKEN`을
씁니다(새 키 없음).

**확인**: Actions → Weekly Push → Run workflow(기본 dry run: 대상 수만 세고 보내지 않음). 실제로 보내려면
`dry_run`을 끄고 실행합니다(이미 이번 주에 받은 기기에는 다시 보내지 않음). 로그와 Job Summary에는 수만 남습니다.

| 무엇 | 파일 |
| --- | --- |
| 스위치, 구독 | `src/state/weeklyReminder.js`, `src/state/weeklyReminderPush.js`, `src/components/WeeklyReminderToggle.jsx`, `src/copy/reminder.js` |
| 알림 표시·탭 | `src/serviceWorker/worker.js` (`push`, `notificationclick`, `pushNotice`) |
| 서버 표·함수 | `supabase/migrations/20261129000000_push_subscriptions.sql` (`push_subscribe`, `push_unsubscribe`) |
| 보내기 | `.github/workflows/weekly-push.yml`, `scripts/send-weekly-push.mjs` |
| 테스트 | `tests/unit/weekly-reminder.test.mjs`, `scripts/check-grants.mjs` (`check:grants`) |
