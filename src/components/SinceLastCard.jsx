import { useEffect, useState } from "react";
import { weekRuleAt } from "../gauntlet/weeklyRules.js";
import { weeklyRuleNow } from "../state/weeklyClock.js";
import { getSideSlot } from "../sideCases.js";
import { fetchBoardPosts } from "../telemetry.js";
import { countPostsSince, newSideCases, sinceLastLines } from "../sinceLastItems.js";
import { fill } from "../locale.js";
import words from "../copy/sinceLast.js";

// One read of the newest posts; a full page is said as 「… 이상」.
const POST_LIMIT = 50;

/**
 * 「지난번 이후」 (N24): a chunk of its own, fetched by SinceLastSlot.jsx only
 * on a return after three days or more. It borrows the resume card's look
 * (`.resume-panel`), so no style is added, and says only what is there: the
 * case a save is in, this week's rule, the side cases listed since the last
 * visit (on a device that has them open) and the board's posts since then.
 * With none of them it draws nothing. Its two buttons are words only: an
 * icon here would join the icon chunk every first paint downloads. The board is read the way the board
 * screen reads it; a board that cannot be reached just leaves its line out.
 *
 * `merged` (재방문 Q4, 2026-11-30): inside the return block (ReturnHome.jsx),
 * under the 이어하기 card, which already says where the run stopped -- so no
 * resume line and no close, the rest as lines of that block.
 */
export function SinceLastCard({ visit, view, onClose, merged = false }) {
  const { start, season, common } = view;
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    let live = true;
    fetchBoardPosts(POST_LIMIT)
      .then(({ rows }) => live && setPosts(countPostsSince(rows, visit.since)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visit.since]);

  const slot = getSideSlot({ newGamePlusUnlocked: start.newGamePlusUnlocked, caseResults: season.caseResults });
  const lines = sinceLastLines(words, {
    resume: start.hasResumableSave && !merged ? common.activeCaseMeta : null,
    rule: weekRuleAt(weeklyRuleNow()),
    sides: newSideCases(slot, visit.sides),
    posts,
    postLimit: POST_LIMIT,
  });
  if (!lines.length) return null;
  if (merged) {
    return (
      <div className="return-home-since" data-testid="since-last-card" aria-label={words.label} role="group">
        <span>{fill(words.heading, { days: visit.days })}</span>
        {lines.map((line) => (
          <small key={line.key} data-testid={`since-last-${line.key}`}>
            {line.text}
          </small>
        ))}
        {posts > 0 && (
          <button type="button" className="ghost" onClick={() => common.setShowBoard(true)}>
            {words.board}
          </button>
        )}
      </div>
    );
  }
  return (
    <section className="resume-panel" data-testid="since-last-card" aria-label={words.label}>
      <div>
        <span>{fill(words.heading, { days: visit.days })}</span>
        {lines.map((line) => (
          <small key={line.key} data-testid={`since-last-${line.key}`}>
            {line.text}
          </small>
        ))}
      </div>
      <div>
        {posts > 0 && (
          <button type="button" onClick={() => common.setShowBoard(true)}>
            {words.board}
          </button>
        )}
        <button type="button" data-testid="since-last-close" onClick={onClose}>
          {words.close}
        </button>
      </div>
    </section>
  );
}
