import { readFileSync } from "node:fs";

import { getCardChips } from "../../src/gauntlet/gauntletEngine.js";
import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { createSeasonBot } from "./season-bot.mjs";

/**
 * 14-c (2026-12-03): check:endings --report's "Wild card only" rows, played
 * alone and in parts, with what the rows leave out -- the share of seasons
 * each ending takes, the pot a wild window cashes (busts as 0; the vault
 * itself is banked only as a case closes) and where the wild card's 24 chips
 * sit among the cards a hand stakes. Not a check: it asserts nothing, no CI
 * step runs it, and nothing it imports plays differently for it (the default
 * bot's output is byte for byte what it was).
 *
 *   node scripts/sim/wild-card-report.mjs                          600 seasons a hand
 *   WILD_SEASONS=150 WILD_OFFSET=150 node scripts/sim/wild-card-report.mjs --json part2.json
 *   node scripts/sim/wild-card-report.mjs --merge part1.json part2.json ...
 *
 * The seasons are check:endings's: the same bot (seed 20260927, staged as it
 * plays), reseeded before season i with 20260927 + (i + 1) * 2654435761, so
 * the two hands are the same player at the same walls and differ in the one
 * habit, and season i is the same season whatever part it is played in.
 * WILD_HANDS (default "balanced") names the archetypes measured beside their
 * wild-staking twins; "money" asks whether the money hand ever stakes it (Q7).
 */

const SEASONS = Number(process.env.WILD_SEASONS) || 600;
const OFFSET = Number(process.env.WILD_OFFSET) || 0;
const BASES = (process.env.WILD_HANDS || "balanced").split(",").map((hand) => hand.trim()).filter(Boolean);
const ENDINGS = ["collapse", "open-oversight", "evidence-reform", "human-record", "profitable-silence", "cold-justice", "field-pact", "quiet-cover", "open-question"];

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(name);
  return at < 0 ? null : args[at + 1];
};

const newTotal = () => ({ seasons: 0, windows: [], banked: [], endings: {}, dealtWild: 0, stakedWild: 0, wildWindows: 0, wildBusts: 0, wildPot: 0, otherWindows: 0, otherBusts: 0, otherPot: 0, chips: {} });

function playHands() {
  const staged = STAGED && !args.includes("--whole");
  const bot = createSeasonBot({ seed: 20260927, staged });
  const out = {};
  for (const base of BASES) {
    if (!bot.archetypes[base]) throw new Error(`no archetype ${base}`);
    const twin = `${base} + wild`;
    bot.archetypes[twin] = { ...bot.archetypes[base], wildOnly: true };
    for (const hand of [base, twin]) {
      const total = newTotal();
      for (let index = OFFSET; index < OFFSET + SEASONS; index += 1) {
        bot.reseed((20260927 + Math.imul(index + 1, 2654435761)) >>> 0);
        let windows = 0;
        let banked = 0;
        const watch = ({ verdict, card, dealtWild, board }) => {
          windows += 1;
          banked += verdict.secured;
          if (dealtWild) total.dealtWild += 1;
          const wild = card.type === "reframe";
          const bust = verdict.outcome !== "cash";
          if (wild) {
            total.stakedWild += 1;
            total.wildWindows += 1;
            total.wildBusts += bust ? 1 : 0;
            total.wildPot += bust ? 0 : verdict.pot;
          } else {
            total.otherWindows += 1;
            total.otherBusts += bust ? 1 : 0;
            total.otherPot += bust ? 0 : verdict.pot;
            const chips = getCardChips(card, board);
            total.chips[chips] = (total.chips[chips] ?? 0) + 1;
          }
        };
        const season = bot.playSeason(`wild:${index}`, hand, false, watch);
        total.seasons += 1;
        total.windows.push(windows);
        total.banked.push(banked);
        total.endings[season.ending.id] = (total.endings[season.ending.id] ?? 0) + 1;
      }
      out[hand] = total;
    }
  }
  return out;
}

function merge(parts) {
  const out = {};
  for (const part of parts) {
    for (const [hand, total] of Object.entries(part)) {
      const into = (out[hand] ??= newTotal());
      for (const [key, value] of Object.entries(total)) {
        if (Array.isArray(value)) into[key].push(...value);
        else if (typeof value === "number") into[key] += value;
        else for (const [inner, count] of Object.entries(value)) into[key][inner] = (into[key][inner] ?? 0) + count;
      }
    }
  }
  return out;
}

const mean = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
const quantile = (list, q) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
};
const pct = (part, whole) => ((100 * part) / Math.max(1, whole)).toFixed(1);

function report(out) {
  const hands = Object.keys(out);
  console.log(`Wild card only, played alone (14-c; ${out[hands[0]].seasons} seasons a hand, check:endings's seeds)`);
  for (const hand of hands) {
    const t = out[hand];
    const chipList = Object.entries(t.chips).flatMap(([chips, count]) => Array(count).fill(Number(chips)));
    const under = chipList.filter((chips) => chips < 24).length;
    console.log(
      `  ${hand}: windows a season ${mean(t.windows).toFixed(1)} (p10/p50/p90 ${quantile(t.windows, 0.1)}/${quantile(t.windows, 0.5)}/${quantile(t.windows, 0.9)}), banked a season mean ${Math.round(mean(t.banked))} (p10/p50/p90 ${quantile(t.banked, 0.1)}/${quantile(t.banked, 0.5)}/${quantile(t.banked, 0.9)}); wild dealt on ${pct(t.dealtWild, t.wildWindows + t.otherWindows)}%, staked on ${pct(t.stakedWild, t.wildWindows + t.otherWindows)}% of windows`,
    );
    console.log(
      `    wild windows ${t.wildWindows}: bust ${pct(t.wildBusts, t.wildWindows)}%, pot a window ${Math.round(t.wildPot / Math.max(1, t.wildWindows))}; other windows ${t.otherWindows}: bust ${pct(t.otherBusts, t.otherWindows)}%, pot a window ${Math.round(t.otherPot / Math.max(1, t.otherWindows))}; other cards' chips p10/p50/p90 ${quantile(chipList, 0.1)}/${quantile(chipList, 0.5)}/${quantile(chipList, 0.9)}, under 24 on ${pct(under, chipList.length)}%`,
    );
    console.log(`    endings: ${ENDINGS.map((id) => `${id} ${t.endings[id] ?? 0} (${pct(t.endings[id] ?? 0, t.seasons)}%)`).join(", ")}`);
  }
  for (let i = 0; i + 1 < hands.length; i += 2) {
    const [a, b] = [out[hands[i]], out[hands[i + 1]]];
    console.log(
      `  ${hands[i + 1]} against ${hands[i]}: windows ${pct(mean(b.windows) - mean(a.windows), mean(a.windows))}%, banked ${pct(mean(b.banked) - mean(a.banked), mean(a.banked))}%, human-record ${pct(a.endings["human-record"] ?? 0, a.seasons)}% -> ${pct(b.endings["human-record"] ?? 0, b.seasons)}%`,
    );
  }
}

const merged = flag("--merge") ? merge(args.slice(args.indexOf("--merge") + 1).map((file) => JSON.parse(readFileSync(file, "utf8")))) : null;
const out = merged ?? playHands();
const json = flag("--json");
if (json) (await import("node:fs")).writeFileSync(json, JSON.stringify(out));
report(out);
