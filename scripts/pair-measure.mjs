import { spawnSync } from "node:child_process";
import { differingLines, parseEnvList } from "./sim/round-twelve.mjs";

/**
 * Y3 짝 측정 (결정 12-02 Q-Y): one measurement run twice on the same seasons,
 * once under each of two rule settings, and only the lines that differ.
 *
 *   node scripts/pair-measure.mjs --a RULES_MARK23=0 --b "" near-miss
 *   node scripts/pair-measure.mjs --a RULES_MARK24=0 --b "" endings
 *
 * `near-miss` is scripts/report-near-miss.mjs, `endings` scripts/check-endings.mjs
 * (`pressure`, scripts/report-gauntlet-loop.mjs, has no season draw and pairs as
 * it is); any other name is run as a script path. Both runs get `PAIR_RUN=1`
 * (every season on a seed of its own, round-twelve.mjs `PAIRED`), so the hands
 * dealt stay the same and the two differ by the rule alone. `--a` and `--b` are
 * `KEY=VALUE,KEY=VALUE` laid over this process's env; `--full` prints both
 * outputs whole as well. A rule read once a process (the RULES_MARK switches)
 * is why the two are two processes.
 */

const SCRIPTS = { "near-miss": "scripts/report-near-miss.mjs", endings: "scripts/check-endings.mjs", pressure: "scripts/report-gauntlet-loop.mjs" };

const args = process.argv.slice(2);
const options = { a: "", b: "", full: false, extra: [] };
let target = null;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--a" || arg === "--b") options[arg.slice(2)] = args[(index += 1)] ?? "";
  else if (arg === "--full") options.full = true;
  else if (target === null) target = arg;
  else options.extra.push(arg);
}
if (!target) {
  console.error("usage: node scripts/pair-measure.mjs --a KEY=VALUE[,...] --b KEY=VALUE[,...] [--full] near-miss|endings|pressure|<script> [args]");
  process.exit(2);
}
const script = SCRIPTS[target] ?? target;

function run(label, envText) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [script, ...options.extra], {
    env: { ...process.env, PAIR_RUN: "1", ...parseEnvList(envText) },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return { label, envText, status: result.status, out: `${result.stdout ?? ""}${result.stderr ? `\n[stderr]\n${result.stderr}` : ""}`, seconds: (Date.now() - started) / 1000 };
}

const a = run("A", options.a);
const b = run("B", options.b);
const rows = differingLines(a.out, b.out);
console.log(`Pair measure: ${script} ${options.extra.join(" ")}`.trim());
for (const side of [a, b]) console.log(`${side.label}: ${side.envText || "(env as is)"} -- exit ${side.status}, ${side.seconds.toFixed(0)}s`);
console.log(`${rows.length} line(s) differ.`);
for (const row of rows) {
  console.log(`@${row.line}`);
  console.log(`  A ${row.a}`);
  console.log(`  B ${row.b}`);
}
if (options.full) {
  for (const side of [a, b]) {
    console.log(`\n===== ${side.label} (${side.envText || "env as is"}) =====`);
    console.log(side.out);
  }
}
process.exitCode = a.status || b.status ? 1 : 0;
