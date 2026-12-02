import assert from "node:assert/strict";
import { test } from "node:test";

import { nodes, reframeRouteNodes } from "../../src/gameData.js";
import { getReframeTarget, withEnteredClock } from "../../src/state/caseRoutes.js";

/**
 * 사건 글 Q4 (the owner's answer of 2026-12-02, (1)): the hidden route's scene
 * shows the clock of the scene 판을 다시 짠다 opened it from, so a route opened
 * late does not send the hours backwards.
 */
const opened = (caseId, fromNodeId, routeId = reframeRouteNodes[caseId]) => ({
  caseId,
  nodeId: fromNodeId,
  reframe: true,
  reframeOpenedRoute: true,
  reframeBranchId: routeId,
});

test("사건 13 opened from 「생중계 당일 · 01:10」 stays at that hour, not 「생중계까지 D-5」", () => {
  const route = nodes.c13_route_system;
  assert.equal(route.clock, "생중계까지 D-5", "the route's own clock is the early one");
  const shown = withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction")]);
  assert.equal(shown.clock, nodes.c13_offer_reaction.clock);
  assert.equal(shown.sourceClock, nodes.c13_offer_reaction.clock, "the plate reads the same hour");
  assert.equal(shown.text, route.text, "only the clock moves");
  assert.equal(shown.place, route.place);
  assert.deepEqual(shown.choices, route.choices);
  assert.equal(route.clock, "생중계까지 D-5", "the graph is not changed");
  assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction")]), shown, "the same scene comes back for the same clock");
});

test("사건 23 and 33 do not go back a week either", () => {
  for (const [caseId, fromNodeId] of [["case23", "c23_lobby_reaction"], ["case33", "c33_summons_reaction"]]) {
    const routeId = reframeRouteNodes[caseId];
    assert.equal(getReframeTarget(caseId, fromNodeId), routeId, `${fromNodeId} opens the hidden route`);
    assert.notEqual(nodes[routeId].clock, nodes[fromNodeId].clock);
    assert.equal(withEnteredClock(nodes[routeId], routeId, [opened(caseId, fromNodeId)]).clock, nodes[fromNodeId].clock, caseId);
  }
});

test("a scene whose clock changed (a language switch) is read again, not kept", () => {
  const route = { ...nodes.c13_route_system };
  const saved = nodes.c13_offer_reaction;
  try {
    nodes.c13_offer_reaction = { ...saved, clock: "01:10" };
    assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction")]).clock, "01:10");
    nodes.c13_offer_reaction = { ...saved, clock: "1:10 a.m." };
    assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction")]).clock, "1:10 a.m.");
  } finally {
    nodes.c13_offer_reaction = saved;
  }
});

test("a translated scene keeps the Korean clock of the scene it came from for its plate", () => {
  const route = { ...nodes.c13_route_system, clock: "D-5 to the broadcast", sourceClock: "생중계까지 D-5" };
  const saved = nodes.c13_offer_reaction;
  nodes.c13_offer_reaction = { ...saved, clock: "Broadcast day · 01:10", sourceClock: saved.clock };
  try {
    const shown = withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction")]);
    assert.equal(shown.clock, "Broadcast day · 01:10");
    assert.equal(shown.sourceClock, saved.clock);
  } finally {
    nodes.c13_offer_reaction = saved;
  }
});

test("everything else keeps its own clock", () => {
  const route = nodes.c13_route_system;
  assert.equal(withEnteredClock(route, "c13_route_system"), route, "no log");
  assert.equal(withEnteredClock(route, "c13_route_system", []), route, "an empty log");
  assert.equal(withEnteredClock(route, "c13_route_system", [{ ...opened("case13", "c13_offer_reaction"), reframeOpenedRoute: false }]), route, "a reframe that opened nothing");
  assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "c13_offer_reaction"), { caseId: "case13", nodeId: "c13_route_system" }]), route, "a card played after the route opened");
  assert.equal(withEnteredClock(nodes.c13_offer, "c13_offer", [opened("case13", "c13_offer_reaction", "c13_offer")]), nodes.c13_offer, "a scene that is not the hidden route");
  assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "a_scene_an_older_graph_had")]), route, "a scene the graph does not have");
  try {
    nodes.__same_clock = { clock: route.clock, choices: [] };
    nodes.__no_clock = { choices: [] };
    assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "__same_clock")]), route, "the same clock");
    assert.equal(withEnteredClock(route, "c13_route_system", [opened("case13", "__no_clock")]), route, "a scene with no clock");
  } finally {
    delete nodes.__same_clock;
    delete nodes.__no_clock;
  }
  assert.equal(withEnteredClock(null, "c13_route_system", [opened("case13", "c13_offer_reaction")]), null, "no scene");
});
