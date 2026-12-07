# Terminology (ko / en / ja)

One word per idea in each language, so a term the table taught in prologue 01
reads the same in case 07 and on every screen. Korean is the source and is
never changed to fit this table; English and Japanese follow it. The game's
own words on screen (`src/locales/<lang>/screens/`) are the reference, and
`tests/unit/terminology.test.mjs` holds the screen copy to the rows marked
**held**.

Written 2026-11-16 (N31, 결정 Q8 (1)) from the two translation notes of the
store work (영어 용어집 10-25, 일본어 용어집 10-28, kept outside git) and from
what the copy actually says today.

## Style

- **Korea stays Korea.** Seoul places, Korean names (family name first),
  won amounts. No numbers change: dates, times, amounts, ratios, head-counts
  are the canon's (`docs/canon.md`).
- **English**: short declarative sentences, present tense, second person
  ("you"). No hard-boiled noir. Scene titles in Title Case; an outcome's
  title is a sentence in sentence case ("You wrote one name in the author box
  and filed it").
- **Japanese**: です・ます for the narrator and the screens, the characters'
  own register in quotes. Katakana names with a middle dot (オ・ジヌ). The
  makers say 私たち.
- **The makers' voice** (board, notices) is 「우리」 / "we" / 私たち.
- A card label is one action, short enough for a phone line; a question is
  one sentence. A rewrite that lengthens a label is measured on Linux CI
  (Noto CJK) before it ships.

## Game terms

| 한국어 | English | 日本語 | Note |
|---|---|---|---|
| 사건 / 장면 / 시즌 / 프롤로그 | Case / Scene / Season / Prologue | 事件 / シーン / シーズン / プロローグ | 「事件01」「Case 01」 |
| 판 | hand | 勝負 | 「이번 판」 this hand / この勝負 |
| 테이블 | the table | テーブル | ja 卓 only in 卓を組み替える (below) |
| 판돈 | stake | 賭け金 | **held**: not "pot", "bet" (en); not 掛け金, ベット (ja) |
| 칩 | chips | チップ | |
| 금고 | the Vault | 金庫 | **held**: capital V on screens |
| 벽 | the Wall | 壁 | **held**: capital W on screens; a wall in a room stays "wall" |
| 열기 | Heat | 熱 | 「熱ゲージ」 |
| 심박 | heartbeat | 心拍 | |
| 밀어붙인다 (button) | Push | 押し切る | |
| 확정 (button) | Commit | 確定 | **held**: never "Lock in" (LOCK is its own word) |
| BUST / LOCK / COLD FEET / FRACTURE / OVERCLOCK | as is | as is | already English |
| 판을 다시 짠다 (wild card) | Reframe the Table | 卓を組み替える | |
| 논리 콤보 | Logic Combo | ロジックコンボ | |
| 버스트 점수 / 최고 버스트 / 랭크 | Burst Score / Best Burst / Rank | バーストスコア / 最高バースト / ランク | |
| 판단 DNA / 판단 유형 | Judgment DNA / judging type | 判断DNA / 判断タイプ | |
| 결말 / 판결 | Ending / Verdict | 結末 / 判決 | |
| 이번 주의 규칙 | Rule of the Week | 今週のルール | |
| 사건 17-1 (사건 사이 이야기; 「번외 사건」은 12-01까지) | Case 17-1 (story between cases) | 事件17-1（事件のあいだの物語） | never "side case" / 番外 on screen |
| 스토리 모드 / 테이블 시간 | Story Mode / Table Time | ストーリーモード / テーブル時間 | |
| 명예의 전당 | Hall of Fame | 名誉の殿堂 | **held** (ja): not 殿堂 alone |
| 도구 드래프트 / 도감 | Tool Draft / Tool Index | ツール / ツール図鑑 | |
| 분석관 (the player) | the analyst / Analyst | 分析官 | |
| 사건 파일 | Case File | 事件ファイル | |
| 눈에 띔 | Noticed | 目立ち | 판 규칙 5 (G1). 같은 방향 다섯 번째부터 쌓임, 적발은 「적발」 / caught / 摘発 |
| 결재 판 | Sign-off hand | 決裁の勝負 | 판 규칙 5 (G6). 사건의 마지막 판 |
| 숨 고르기 (판 위 버튼) | Catch breath | 息を整える | 판 규칙 5 (G7). ko는 드래프트를 넘기는 「숨 고르기」(en catch your breath, ja ひと息つく)와 같은 말 |
| LOCK 닫힘 | LOCK shut | LOCK停止 | 판 규칙 5 (G3) |
| 이번 사건만 | This case only | この事件だけ | N26. 사건 09·11·14·16과 막 비틀기의 패널 |
| 막 비틀기: 합병 / 흩어진 자리 / 청문회 | The Merger / Scattered Desks / The Hearing | 合併 / 散らばった席 / 公聴会 | 판 규칙 5 (G5). 3·5·7막 |
| 막 비틀기: 떠넘겨진 손실 / 뒤늦은 청구서 / 학습된 벽 / 진술 고정 / 실명 서명 | Passed Down / The Late Bill / The Trained Wall / On the Record / Signed by Name | 押しつけられた損失 / 遅れてきた請求書 / 学習された壁 / 供述の固定 / 実名の署名 | 판 규칙 6 (G5). 1·2·4·6·8막 |
| 서명란: 이름만 쓴다 / 조건을 단다 | The signature line: Name only / With conditions | 署名欄: 名前だけ書く / 条件をつける | 판 규칙 6 (G5 8막). 고르지 않으면 조건을 단다(판 규칙 36부터 시작한 시즌은 골라야 첫 판이 열림) |
| 조서에 남은 자세 | On record until the Case ends | 調書に残った構え | 판 규칙 6 (G5 6막). 자세 줄의 고정 표시 |
| 지난 판 N에서 터짐 | Last BUST at N | 前回NでBUST | 판 규칙 6 (G15). 숨 고르기 옆, 60 이상이면 열기 −14(판 규칙 8부터 벽 +5, G22) |
| 낮게 끊으면 감사 / 왜 | Low cash = audit / Why | 低く確定で監査 / なぜ | G17. 감사 한도 한 칸 앞에서 지금 확정하면 칸이 찰 때의 경고, 감사로 잃은 결과의 이유 줄 |
| 다시 뽑기 / 하나 더 | Reroll / One more | 引き直し / もう一つ | 도구 드래프트 |
| 판돈 배수는 합쳐 ×1.6까지 (도구 겹침) | pay ×1.6 at most together | 合わせて1.6倍まで | 판 규칙 7 (G11c). 드래프트 안내 줄. 혼자 더 큰 도구는 그 값 |
| 이번 서명란 (「이름만」의 벽 값) | this signature line | 今回の署名欄 | 판 규칙 7 (G16). 사건마다 1~3, 사건 49는 3 |
| 여는 판돈: 보통으로 연다 / 크게 연다 | Opening stake: Open normally / Open big | 開く賭け金: 普通に開く / 大きく開く | 판 규칙 8 (G23). 사건 08~42의 첫 판 전, 고르지 않으면 보통 |
| 판에서 연 문 | The door you opened at the table | 勝負で開いた扉 | 판 규칙 8 (G26). 시즌 결말 리포트의 한 줄 |
| 아슬아슬 | Close call | ギリギリ | 판 규칙 9 (G30). 벽까지 3 이하 확정, 판돈 ×1.25 |
| 장부 매끈함 / 같은 자리면 감사 | Ledger too smooth / Same spot = audit | 帳簿のなめらかさ / 同じ位置で監査 | 판 규칙 9 (G35). 열기 ±1 안 확정 5번이면 감사 |
| ○○가 건넨 것 | Handed over by … | …が渡したもの | 판 규칙 9 (G33). 드래프트 첫 칸 |
| 보상금 / 덮은 기록 | Compensation / Covered record | 補償金 / 隠した記録 | 판 규칙 9 (G34). 결과 화면, 6개 이상이면 판 규칙 10 (G41)에서 결말이 기움 |
| NEW GAME+ · 이번 시즌은 이 막에 선 규칙 | NEW GAME+ · this act’s rule this season | NEW GAME+ · 今シーズンこの幕に立つ規則 | 판 규칙 9 (G36). 자리를 옮겨 선 막 비틀기 |
| 유지비 | upkeep | 維持費 | 판 규칙 11 (G38). 사건 파일의 「현금 100 → 93(유지비)」 |
| 이 장면의 기록: ×N 이상 확정하면 열림 | This scene’s record: opens on a cash of ×N or more | このシーンの記録: ×N以上で確定すると開く | 판 규칙 11 (G39). N은 32 |
| 심박 110 넘게 두 번 끊으면 오버클럭 | Commit twice at Heartbeat 110+ for Overclock | 心拍110以上で2回確定するとオーバークロック | 판 규칙 12 (G46). 판의 OVERCLOCK 줄(꺼짐). 이어짐 「한 번 더 심박 110+에서 확정하면 오버클럭」, 해금 안내 `introTwelve` |
| 운영비 | running costs | 運営費 | 판 규칙 13 (G44). 사건 파일의 「현금 100 → 70(운영비)」, 11의 유지비를 대신함 |
| ×32 이상 확정하면 사람 피해 절반 | Commit at ×32+ and human cost is halved | ×32以上で確定すると人的被害は半分 | 판 규칙 13 (G47). 사람 피해가 붙는 카드의 판 위 한 줄 |
| STEADY LINE / EXPOSED HAND / ENCORE | as is | as is | 판 규칙 16 (G52 G55 G54). 충전한 STEADY·EXPOSE 확정이 다음 판에 남기는 카드(벽 +2·열기 −12·4초 / 칩 ×1.35)와 도구(판돈 +12%). 번역하지 않음 |
| 받은 메시지 / 메신저 / 메일 | Messages / Message / Mail | 受信メッセージ / メッセンジャー / メール | 2026-11-30. 머리의 아이콘이 여는 목록, 안 읽은 수 표시. 「톡」이라 부르지 않음 |
| 오늘의 1면 | Today's front page | 今日の一面 | 첫 화면 위쪽의 신문 지면 블록. 기사의 날짜는 작중 날짜(작중 날짜 / In-story date / 作中の日付) |
| 이어하기 카드 | Where you left off | 戻ってきた場所 | 2026-11-30. 다시 온 사람의 첫 화면 맨 위, 어디서·몇 분/며칠 전·`Enter` |
| {gap} 남음 / 밀면 넘을 수 있음 / 밀면 넘음 | {gap} to go / A push may cross it / A push crosses it | あと {gap} / 押せば越えうる / 押せば越える | 2026-12-01 #724 (9-f). 열기 막대 아래 다음 문턱 깃발, 표시만 |
| 받은 톡 (돌아온 첫 화면의 요약) | Messages | 届いたトーク | #725. 판 도중의 목록은 「받은 메시지」이고, 돌아온 첫 화면의 요약 칸·버튼만 화면 말이 「받은 톡」이다 (`src/copy/returnHome.js`) |
| 타이드마크 가제트 | The Tidemark Gazette | タイドマーク・ガゼット | 세계관 신문(옛 석간 원장 / The Evening Ledger / 夕刊元帳) #733 |
| 사건 17-1 (앞 사건 번호 + -1) | Case 17-1 | 事件17-1 | 2026-12-01 #729. 본편에 끼운 옛 번외 11편. 저장 id `side01`…은 그대로 |
| 플레이 데이터 제공 동의 | I agree to share play data | プレイデータの提供に同意 | 2026-12-02 #741. 옛 「플레이테스트 데이터 제공 동의」 |
| 기록 코드 | Record code | 記録コード | #741. 삭제 요청에 쓰는 8자리, 옛 「세션 코드」(코드 이름 `sessionCode`는 그대로) |
| 의견 보내기 | Send feedback | ご意見を送る | #741. 결과 화면의 의견 칸, 옛 「플레이테스트 피드백」 |
| 이 답이면 → {결말} 쪽 / · 판에 따라 바뀔 수 있음 | Ends → {ending} / Likely → {ending} · the table decides | この答えなら → {ending}へ / · 卓次第で変わりうる | 2026-12-02 #742 (9-b). 피날레 마지막 답 카드의 한 줄, 표시만 |
| 툭 | THUD | ドサッ | #739 (10-d). BUST 뒤 다음 장면 그림의 흩어진 서류 옆 의성어 |
| 결재까지 N판 / 판돈 ×1.5 적용됨 | Sign-off in N / Stake ×1.5 applied | 決裁まであとN勝負 / 賭け金 ×1.5 適用済み | 2026-12-02 #753 (11-e). 판돈 이름 밑 줄, 표시만 |
| 이번 막 n번 일함 / 지난 막 n번 일함 | Worked n× this act / Worked n× last act | この幕でn回働いた / 前の幕でn回働いた | 2026-12-03 #767 (12-d). 도구 내려놓기 카드의 줄 |
| 다른 분석관 N% BUST (판단 M번) | Others N% BUST (M calls) | ほかの分析官 N% BUST（判断M回） | 2026-12-03 #765 (D3). 열기 막대 아래 읽기 줄 끝, 판단 20번 이상일 때만 |
| → 첫 조회 무료 | → first scout free | → 最初の照会は無料 | #745, #780에서 「첫 보기 무료」를 화면 용어 조회에 맞춤 |
| ×64 확정 비율 / ×64 이상으로 확정한 판 n / 전체 m판 | ×64+ commits / Hands committed at ×64 or more: n of m | ×64確定の割合 / ×64以上で確定した勝負 n / 全m回 | 2026-12-07 (18-c). 사건 07·12·18 결과 화면, 거울 줄 밑 한 줄. 표시만. 64와 몫(1/8)은 빈칸 |

## People (prologue 01 to case 07)

| 한국어 | English | 日本語 |
|---|---|---|
| 오진우 | Oh Jinwoo | オ・ジヌ |
| 윤상혁 | Yoon Sanghyuk | ユン・サンヒョク |
| 한서윤 | Han Seoyun | ハン・ソユン |
| 임경수 | Lim Kyungsoo | イム・ギョンス |
| 반재욱 | Ban Jaewook | パン・ジェウク |
| 정해린 | Jung Haerin | チョン・ヘリン |
| 이민서 | Lee Minseo | イ・ミンソ |
| 차지원 | Cha Jiwon | チャ・ジウォン |

Titles go before the name in English (Assistant Manager Oh, Team Head Yoon)
and after the full name in Japanese narration (オ・ジヌ代理, ユン・サンヒョクチーム長;
spoken lines may shorten it, ハン課長). The full cast is each
dictionary's `speakers` (`src/locales/<lang>/index.js`).

## Not settled yet

- 판 in long prose: "hand" reads as cards; a human reviewer may prefer
  "round" in a few story lines. Screens keep "hand".
- ja 卓 vs テーブル in narrative lines outside 卓を組み替える (about 70 in
  prologue 01 to case 07, all in that metaphor today).
