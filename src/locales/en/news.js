/**
 * 석간 원장 in English: the paper's name, its sections and each article's
 * headline and summary (src/news/newsIndex.js `ARTICLES`, by slug), for the
 * start screen's 오늘의 1면. The article pages stay Korean; the front page
 * links to them as the Korean original. A bracketed kicker in the Korean
 * title (`[월요 인터뷰]`) is its own `kicker` here, and `title` is the rest.
 *
 * Fetched only beside the front page (src/news/newsLocale.js
 * `loadNewsWords`), never in the first paint.
 */
export default {
  paper: "The Evening Ledger",
  date: "{monthName} {day}, {year}",
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  sections: {
    경제: "Economy",
    해설: "Explainer",
    인터뷰: "Interview",
    "생활·재테크": "Living & Money",
    단신: "Briefs",
    종합: "Top News",
    사회: "Society",
    사설: "Editorial",
    금융: "Finance",
    독자투고: "Letters",
    산업: "Industry",
    르포: "Reportage",
    IT: "Tech",
    기자수첩: "Reporter’s Notebook",
    지역: "Regional",
    칼럼: "Column",
    "생활·소비자": "Consumers",
    교육: "Education",
    기획: "Special Report",
    인사: "Appointments",
    생활: "Living",
    방송: "Broadcasting",
    법조: "Courts",
  },
  articles: {
    "kyungdong-bank-sold": {
      title: "Kyungdong Bank sold to US-based Kingsdale Partners, renamed 'KD Bank'",
      summary: "Four months of sale talks are over. With word that small loans will be cleared out, branch phones rang all day.",
    },
    "kd-group-launch": {
      title: "KD Financial Group launches: bank, capital, life under one roof",
      summary: "On its first day as a holding company, a Group Strategy Office opened on the 33rd floor of headquarters. An autumn start in a shaky market.",
    },
    "debt-ratio-clauses": {
      kicker: "Q&A Explainer",
      title: "Why more business loan contracts now carry a 'debt ratio cap'",
      summary: "As rates jumped, banks began rewriting one line in their contracts. We asked what happens when a company goes over that number.",
    },
    "flowon-founder-interview": {
      kicker: "Monday Interview",
      title: "FlowOn founder Kwon Taeho: 'The 3 a.m. conveyor is my office'",
      summary: "We met the founder of the dawn-delivery company on the warehouse floor, as its second fulfillment center in Gimpo gets ready to open.",
    },
    "smart-logistics-3": {
      title: "Banks push 'Smart Logistics No. 3': five questions before you sign up",
      summary: "A product that funds a logistics company’s growth sells well at neighborhood bank counters. First ask whether the principal is guaranteed.",
    },
    "briefs-2023-08": {
      kicker: "Finance & Industry Briefs",
      title: "Group research lab opens in Hapjeong-dong, and more",
      summary: "KD Financial Group’s research unit opens, Gunsan’s Saebom Credit Union marks its founding day, Mangwon Market holds its summer fair, and more this week.",
    },
    "flowon-72-hours": {
      title: "FlowOn owes 14 suppliers; main bank starts '72-hour due diligence'",
      summary: "Three days of cash left. The dawn-delivery company with 1,140 employees once again faces the numbers.",
    },
    "onsae-312-homes": {
      title: "Onsae Care dispatch stops, 312 homes unvisited: 'No one is in charge'",
      summary: "For a whole day, no one came to the homes of elderly people living alone. Trace the rules back up, and at the very top sits a number.",
    },
    "editorial-no-name-at-the-top": {
      kicker: "Editorial",
      title: "Who answers for a rule with no person at the top?",
      summary: "The Onsae care gap is not something to pass off as a mistake in the field. First find out where the budget cap came down from.",
    },
    "missing-dissent-hearing": {
      title: "Fallout from 'missing dissent' report: lawmakers call KD Bank employee",
      summary: "Lawmakers moved after a report that the lone written objection to a 31-billion-won loan three years ago cannot be found in the company system.",
    },
    "voluntary-compensation": {
      title: "KD’s 30bn-won 'voluntary payout' comes with a 'no lawsuit' pledge",
      summary: "17 million won per person on average. The victims’ group is reading the conditions before the money. The mediation deadline is ten days away.",
    },
    "gaeul-tteokbang-interview": {
      kicker: "People and Shops",
      title: "Moon Gaeul of Mangwon Market: 'Call us by our names, not numbers'",
      summary: "We met the head of the victims’ group at Gaeul Rice Cake Shop after the holiday rush. Talk of rice cakes turned into talk of ledgers.",
    },
    "sangsaeng-esg-fund": {
      title: "'Sangsaeng ESG Fund' hits 107bn won in two weeks; buyers average 71",
      summary: "Retirees whose deposits had matured signed up at the counter. The name sounds kind; what it holds is at the back of the prospectus.",
    },
    "reader-contract-worker": {
      kicker: "Letter to the Editor",
      title: "A 3rd-year contract worker writes on the eve of a full-time interview",
      summary: "The interview falls on the morning of a younger sibling’s college entrance exam. A contract worker in finance wrote this after getting ready to see the sibling to the exam hall.",
    },
    "robots-night-shift": {
      title: "120 robots for the warehouse; 80 on the night shift get a 4 a.m. text",
      summary: "The robots are leased, not bought. Rent is 340 million won a month, and a committee decides in six days whether to approve it.",
    },
    "hoegi-bookshop-72-hours": {
      kicker: "Reportage",
      title: "Three days in Hoegi-dong’s book alley, its demolition moved up",
      summary: "A date set for April became January 22 at 6 a.m. We followed the people carrying cardboard boxes down the alley at minus 11 degrees.",
    },
    "noah-replaces-echo": {
      title: "KD Data Lab’s AI review engine NOAH goes live next month; ECHO retires",
      summary: "The system that checked lending decisions steps aside, and an engine that decides applications itself takes over. Where its training data came from is an open question.",
    },
    "rejected-in-0-8-seconds": {
      title: "Loan denied in 0.8 seconds; co-op: 'Over a dead person’s record?'",
      summary: "A small factory in Incheon’s Namdong Industrial Complex, just reopened, stalled trying to buy one machine. The reason code: R-17.",
    },
    "one-share-shareholders": {
      title: "KD AGM in 11 days: 3,118 one-share holders 'reasons, not votes'",
      summary: "Together they hold 0.0008%. Still, some travel the country with proxy forms. Item 3 is the election of an inside director.",
    },
    "reporters-note-no-results": {
      kicker: "Reporter’s Notebook",
      title: "No one signed the words 'no operating results'",
      summary: "A reporter handed the notice dissolving the group’s research unit, on the one line that could not be found inside it.",
    },
    "pyeongtaek-crane": {
      title: "Pyeongtaek 22-story site idle 3 months; a foreman is up on the crane",
      summary: "The 62-billion-won project finance loan on the half-built 22-story officetel in Godeok falls due on the 27th. Beneath the crane, people wait with their pay slips.",
    },
    "gunsan-credit-union-line": {
      title: "180 in line from 4 a.m. at Saebom Credit Union, over one screenshot",
      summary: "A one-line rumor, 'It won’t make it through the month,' spread from Friday night. What happened at a Gunsan neighborhood bank of 4,812 members?",
    },
    "column-every-decade": {
      kicker: "Economy Column",
      title: "The same order comes down every decade: 'Make the numbers fit'",
      summary: "Spring 1998, autumn 2008, and the years when rates jumped. People who worked long at bank counters remember much the same scene.",
    },
    "fine-print-6-5-points": {
      title: "Terms in 6.5-point type: if your insurance claim has been denied",
      summary: "More people say they were turned down over one line of small print. Here is what you can do, in order, from the day the notice arrives.",
    },
    "bulk-sale-singapore": {
      title: "KD Capital to sell 427bn won of bad loans to Singapore fund at once",
      summary: "The debts of 3,860 borrowers are crossing the sea. The signing is Thursday, just ahead of the top shareholder’s quarterly review.",
    },
    "prosecutors-raid": {
      title: "Prosecutors raid KD Capital and Group Strategy Office on 3 charges",
      summary: "It comes eight days after the Financial Supervisory Service began its regular inspection. Sixty empty boxes went in.",
    },
    "whistleblower-three-lines": {
      title: "Fired, sued, told to move out: 3 days after a whistleblower’s report",
      summary: "A former group employee handed over 1,212 pages; the company answered in three lines. We looked at how far the law really protects a whistleblower.",
    },
    "monsoon-flood-loans": {
      title: "Downpour floods markets; flood loans denied over 'flood history'",
      summary: "Mangwon Market and the Namdong Industrial Complex went under. Emergency loan requests piled up before the water drained, but the review engine reads having flooded as a risk.",
    },
    "reaction-log-leak": {
      title: "380,000 lines of the research unit’s 'reaction logs' leak online",
      summary: "How many seconds each of 63 participants hesitated over every choice is out in full on an anonymous forum. Names are masked, but it is too early to relax.",
    },
    "class-action-first-hearing": {
      title: "1,740-plaintiff class action opens: 87 market people for 72 seats",
      summary: "Merchants came to court carrying boxes of rice cakes. At issue is whether 212 people with no loan papers can be plaintiffs.",
    },
    "lending-doors-narrow-1997": {
      title: "As the won slides at year-end, banks narrow the door to business loans",
      summary: "Even rollovers got tougher this December: 'We are looking again at loans we used to extend.' Review reports grew twice as thick, and factory districts and markets held their breath.",
    },
    "small-loans-cleared-1998": {
      title: "'20 years with this bank, strangers overnight': small loans cut first",
      summary: "A sold bank waiting for its new sign is taking small loans off its books first. We met market merchants who got the registered letters.",
    },
    "kingsdale-stake-sale-2014": {
      title: "Kingsdale trims KD Financial stake, stays top holder at about 30%",
      summary: "Its first large sale in the 16 years since it bought Kyungdong Bank. It calls this 'lightening the load, not leaving,' but some worry about the pressure of quarterly numbers.",
    },
    "flowon-series-funding-2021": {
      title: "Dawn-delivery FlowOn raises big round, plans 2nd large Gimpo center",
      summary: "Order at 11 p.m., delivered by 7 a.m. A company that grows fast and spends fast; its next hurdle is a bank loan.",
    },
    "small-factories-rates-2022": {
      title: "Rates rise; Hwagok-dong workshops fear the money borrowed for wages",
      summary: "In an alley of packaging workshops, we met owners who worry over interest and ledgers together.",
    },
    "flowon-loan-secured-2023": {
      title: "FlowOn secures 31bn won from KD Bank; Gimpo second center gets a push",
      summary: "The loan review committee approved it. Some urge caution over the financial terms in the contract and the numbers attached to the baseline.",
    },
    "editorial-sales-stickers": {
      kicker: "Editorial",
      title: "Take the 'sales champion' stickers off bank lobbies",
      summary: "Staff who sell investment products should be judged on how accurately they explain them, not on how many they sell.",
    },
    "explainer-ai-lending-2024": {
      kicker: "Q&A Explainer",
      title: "What changes when AI reviews your loan?",
      summary: "It is fast and consistent, but a rejection’s reason comes as one code, and exceptions may disappear. We ask about the signature line behind the machine.",
    },
    "onsae-care-selected-2024": {
      title: "Onsae Care wins integrated care grant: visits for 4,200 in need",
      summary: "Its strength is dispatch that sends the same caregiver to the same elder, again and again. Carrying grant money and bank debt at once remains a problem to solve.",
    },
    "novaworks-tender-2025": {
      title: "Novaworks IT bid nears deadline; '18% cost cut' demand rattles bidders",
      summary: "Is it a number you get by planning well, or by leaving something out? Where the payments go, and security, are also at issue.",
    },
    "haeon-partners-liquidation": {
      title: "Haeon Partners, registered at a Gyeongpo guesthouse, files to dissolve",
      summary: "'Never saw anyone use the office.' A consulting firm with no known staff or sales disappears in three days. Where did its quarterly advisory fees go?",
    },
    "flowon-creditors-liquidation-vote": {
      title: "FlowOn creditors vote on liquidation in 60 hours; 1,140 staff wait",
      summary: "The bank holding senior collateral does its sums for liquidation; the bank further back, for rehabilitation. The founder’s eldest son sided with the bank. 280 suppliers are watching too.",
    },
    "innovation-committee-launch": {
      title: "KD Innovation Committee to launch live; members named 'on the day'",
      summary: "A live launch next week for the outside review body the group brought out after the parliamentary audit. Its powers, and whether its minutes will be public, are still undecided.",
    },
    "senior-finance-class": {
      kicker: "On the Scene",
      title: "At a senior center money class, the No. 1 question is 'principal'",
      summary: "Three stars next to 'principal' on the whiteboard. We visited a class where seniors practice the questions to ask at the bank counter.",
    },
    "kd-bank-npl-sale-1860": {
      title: "KD Bank sells 186bn won of bad loans in one year-end bundle, at 19%",
      summary: "A year-end sale to clean up the books, priced at 19% of principal. The buyer takes the stacks of loan papers along with the debts.",
    },
    "year-in-numbers-2025": {
      kicker: "Year-End Special",
      title: "Finance in 2025 by the numbers: 72, 312, 410,000, 1,740",
      summary: "We look back on the year through eight numbers with human faces.",
    },
    "editorial-new-year-blank-boxes": {
      kicker: "New Year Editorial",
      title: "This year, put names in the blanks",
      summary: "Transfer orders with the reason box left empty, rules with numbers where people should be. Three demands to fill in the blanks of the financial world.",
    },
    "consent-forms-registered-mail": {
      title: "Consent forms for a 'finished experiment' arrive by mail, with 3m won",
      summary: "Past participants in the group’s research program are getting consent forms after the fact, by registered mail, right before the new AI engine goes live.",
    },
    "personnel-notice-april": {
      title: "KD Financial April 1 appointments: Yoon Sanghyuk named KD Capital CEO",
      summary: "Promotion or transfer for the former Group Strategy Office managing director? Staff of the dissolved research unit were scattered across the affiliates too.",
    },
    "yeouido-cherry-blossoms": {
      title: "Yeouido blossoms peak; office workers: 'Reshuffles before flowers'",
      summary: "A lunchtime walk on Yunjung-ro with ID badges around necks. We strolled through a spring where quarter-end and reshuffle season overlap.",
    },
    "documentary-ads-pulled": {
      title: "A day before documentary airs, financial affiliates pull 14 ads",
      summary: "Word is that an 'advisory note' with two lines of timecodes came with the notices pulling the ads from “The Unsigned.”",
    },
    "reader-courtroom-hallway": {
      kicker: "Letter to the Editor",
      title: "I was one of the 87 standing in the courtroom hallway",
      summary: "A letter from a market merchant who could not get a seat in the gallery on the class action’s first hearing day.",
    },
    "fit-score-41-points": {
      title: "12-minute game, 'fit score 41', rejected: tests reach part-time jobs",
      summary: "No interview, only a score. Where the 'vast data' behind the scoring came from is also in dispute.",
    },
    "hearing-witness-will-attend": {
      title: "Hearing opens Friday; last year’s empty chair says 'I will attend'",
      summary: "An empty chair cannot argue back. Committee members are weighing what to ask the witness who shows up, in their seven minutes each.",
    },
    "gyeongpo-fireworks": {
      title: "Gyeongpo fireworks 9 p.m. tomorrow: guesthouses full, a rush for spots",
      summary: "A late-summer festival on the east coast. Some office workers arrive holding 'vacation orders' written with a brush pen.",
    },
    "board-dismissal-agenda": {
      title: "KD board at 2 p.m.: motion to remove an inside director, 5 of 8 votes",
      summary: "We laid out how the vote works and what is at stake before the meeting. A line missing from the briefing papers is the bigger issue.",
    },
    "verdict-eve-haeon-fees": {
      title: "Advisory-fee breach verdict tomorrow; bank files no-punishment plea",
      summary: "If the victim does not want punishment, the judge has to weigh that. 'We chased that money for three years, and the company does the forgiving.'",
    },
    "loopnow-investment": {
      title: "LoopNow seeks 48bn won from Singapore fund, if a loan is assured",
      summary: "A 15-minute urban delivery company growing on dark stores is walking the path a dawn-delivery company took a few years ago. Some say even the contract structure looks alike.",
    },
    "chuseok-market-steamers": {
      title: "Chuseok rush: six steamers, too few hands at a Mangwon rice cake shop",
      summary: "Steam rises from 4 a.m. at the rice cake shop. Where people talked about the bank a year ago, this year they are shaping songpyeon.",
    },
    "money-clinic-no-suit-agreement": {
      kicker: "Money Clinic",
      title: "A payout with a 'no-suit agreement': 5 things to check before signing",
      summary: "We answer a 73-year-old reader who hesitates before one sentence promising not to sue.",
    },
    "explainer-leak-audit-logs": {
      kicker: "Q&A Explainer",
      title: "Leak probes: do 'the logs tell us everything'?",
      summary: "Logs that point at one person do not end the matter. We asked about records that are too clean, and the rights of the person under investigation.",
    },
    "onsae-weekend-hand-dispatch": {
      title: "Onsae Gangseo hub dispatches by hand all weekend, auto back on Monday",
      summary: "After the dispatch failure, care workers visit the homes left behind in an order drawn up by hand. The homes left are the hardest to reach.",
    },
    "onsae-last-reviewer": {
      title: "Onsae care gap: blame on one 'last reviewer'? HR committee in two days",
      summary: "The day auto dispatch came back on, the group called a disciplinary meeting. Its target is an analyst seconded from the bank.",
    },
    "field-worker-off-the-books": {
      title: "Field worker collapses; financial group calls it 'a personal matter'",
      summary: "For three years he visited victims after work, until he was taken to the ER. The notes he kept are outside his job too.",
    },
    "picks-per-hour-ranking": {
      title: "Live 'rankings' on warehouse break-room screens feed contract renewals",
      summary: "Picks per hour show up as bars. The conveyors fixed and the boxes repacked are counted nowhere.",
    },
    "year-end-extension-calls": {
      title: "Year-end small-business loans: 'no extension' calls come at night",
      summary: "The call center phones owners whose loans will not be extended, all night long. The reason box holds a single line.",
    },
    "sangam-tteokkochi-truck": {
      title: "Sangam-dong park rice-cake skewer truck draws a queue even at sub-zero lunchtime",
      summary: "The owner shaking the sauce bottle handled business loans at a bank until seven years ago. He spoke only briefly, about dates on papers.",
    },
    "suyu-laundry-year-end": {
      title: "Suyu-dong market-alley laundry: year-end shirts wait in line",
      summary: "In party season the ironing runs into the night. The owner, once a bank teller, opened the shop more than nine years ago.",
    },
    "dongdaemun-night-market": {
      title: "Dongdaemun wholesale market opens at 10 p.m., wakes for Lunar New Year rush",
      summary: "Some markets start work as everyone else goes home. A trader who grew up in Changsin-dong's sewing alleys is one of them.",
    },
    "canova-12-percent-banner": {
      title: "Bank's name on exchange's '12% a year' ad; fine print: not insured",
      summary: "Money pours into the exchange the day before a new coin lists. We asked first what the bank's name in the ad means.",
    },
    "gangseo-lane-deposits": {
      title: "One firm owns 37 villa units on a Gangseo lane; deposits wait",
      summary: "Leases are over, but deposits do not come back. The registry a tenant pulled himself showed the same name, row after row.",
    },
    "leavers-payment-rights": {
      kicker: "Q&A Explainer",
      title: "Why do staff who quit keep their payment permissions?",
      summary: "Gone from the HR roster, still on the access list. We asked about an old gap in financial firms' internal controls.",
    },
    "explainer-family-records": {
      kicker: "Q&A Explainer",
      title: "Can a family member's notebook be evidence against the family?",
      summary: "Prosecutors are looking for a financial group executive's private records. We asked whether family can refuse to testify or hand them over.",
    },
    "unpaid-retirement-pension": {
      title: "Pension payments the company skipped go unseen; notices go to the firm",
      summary: "Pay keeps coming while the pension account sits empty for months. How to check your own account.",
    },
    "second-summons-sunday": {
      title: "KD Capital CEO Yoon Sanghyuk summoned again on Sunday",
      summary: "The probe into alleged breach of trust over advisory fees moves to a second summons. Inside the group, some say 'wrapping up reform' should be settled within the summer.",
    },
    "money-clinic-inherited-debt": {
      kicker: "Money Clinic",
      title: "A late family member's debts: don't miss the 'three months'",
      summary: "We answered a 48-year-old reader waiting for debt notices after their father's death.",
    },
    "gyeongpo-buoy-keeper": {
      title: "Gyeongpo Beach's 'buoy keeper' marks his 31st summer",
      summary: "The morning after the fireworks festival, buoys float on a cleaned-up sea. We met the man who sets them out every year.",
    },
    "obituary-lim-gyeongsu": {
      kicker: "Obituary",
      title: "'The reviewer who couldn't throw paper away': Lim Kyungsoo",
      summary: "He reviewed business loans for nearly 40 years and kept the paper originals. The ex-KD Bank team head, who ran a used-book shop in Hoegi-dong, died early on the 15th.",
    },
    "trigger-lab-servers": {
      title: "Where do disbanded Trigger Lab's servers go? Dispute over records",
      summary: "The group's data arm is clearing out the old research unit's servers as 'returned gear'. Is there nothing to keep before they are wiped?",
    },
    "column-blank-boxes": {
      kicker: "Column",
      title: "A signature box may be left blank; responsibility may not",
      summary: "In three years of following this case, what I saw most was not names but blanks. Written at the end of the Chuseok holiday.",
    },
    "timeline-2023-0412": {
      kicker: "Special Report",
      title: "Loan No. 2023-0412: a timeline of three years and five months",
      summary: "We set down, by date, what began with one loan document. The lines still unfilled are written down too.",
    },
  },
};
