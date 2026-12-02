import { ScenePlate } from "../components/ScenePlate.jsx";
import { getOutcomeTone } from "../plateStory.js";

/**
 * 10-a (12-01, A11): a story between cases' ending, drawn as a case's result
 * is -- its last scene's room in the light of the card that closed it
 * (`getOutcomeTone` of that card's effect). Re-exported by the play screen's
 * chunk (PlayScreen.jsx), as the table is: the drawing's modules are there.
 */
export function SideEndingPlate({ node, nodeId, effect }) {
  return <ScenePlate node={node} nodeId={nodeId} variant="result" outcome={getOutcomeTone(effect)} />;
}
