// First: whether the device had the game's data, read before any other module writes (firstVisitProbe.js).
import { hadSavedDataOnLoad } from "./firstVisitProbe.js";
import { createRoot } from "react-dom/client";
import { App, AppErrorBoundary, logCaughtRenderError } from "./App.jsx";
import { ConfirmDialog } from "./components/ConfirmDialog.jsx";
import { claimTabToken, CLOUD_SAVE_ENABLED_KEY, FIRST_HOUR_KEY, readStoredValue, WEEKLY_REMINDER_KEY } from "./appConfig.js";
import { applyAccessibilityToDocument } from "./state/accessibilitySettings.js";
import { installServiceWorker } from "./serviceWorker/register.js";
import { installChunkReload } from "./state/chunkReload.js";
import { loadLocale } from "./locale.js";
import { installInstallPrompt } from "./state/installPrompt.js";
import { startVitalsSample } from "./gameEvents.js";

// Cloud sync is opt-in: a device that never turned it on sends nothing, and
// does not download the code that would. Turning it on in CloudSavePanel
// installs it then (setCloudSaveEnabled).
if (readStoredValue(CLOUD_SAVE_ENABLED_KEY, "0") === "1") {
  import("./cloudSave.js").then(({ installCloudSync }) => installCloudSync()).catch(() => {});
}

// 주 1회 알림 (N25) is opt-in too: only a device that turned it on fetches the
// code that hands its push subscription to the server again, after `load`.
if (readStoredValue(WEEKLY_REMINDER_KEY, "0") === "1") {
  const syncReminder = () => import("./state/weeklyReminderPush.js").then(({ refreshReminderOnOpen }) => refreshReminderOnOpen()).catch(() => {});
  if (document.readyState === "complete") syncReminder();
  else window.addEventListener("load", syncReminder, { once: true });
}

installChunkReload();
// 첫 30분 자동 기록 (firstHourLog.js): a first-visit device, or one with its record, fetches the code that
// keeps one small record (with no backend it keeps nothing); every other device never downloads it.
if (!hadSavedDataOnLoad || readStoredValue(FIRST_HOUR_KEY, "")) {
  import("./firstHourLog.js").then(({ startFirstHour }) => startFirstHour()).catch(() => {});
}
// Before the first paint: a still intro must not start moving and then stop.
applyAccessibilityToDocument();
// 시안 (pc-mid, 2026-12-08): `?pc-mid=1|2|3` draws one of three proposals for the table in a 861px to 1023px
// window with a mouse (styles/app/pc-mid.css). A debug build only; a release folds the line away.
if (__CP_DEBUG_BUILD__) {
  const proposal = new URLSearchParams(location.search).get("pc-mid");
  if (["1", "2", "3"].includes(proposal)) document.documentElement.setAttribute("data-pc-mid", proposal);
}
// Started here so the answer is usually in before the runtime chunk is.
claimTabToken();
// After `load`, and only in a release: what lets an installed copy open with
// no connection (serviceWorker/worker.js).
installServiceWorker();
// Before the intro renders: the browser's install offer can arrive first (state/installPrompt.js).
installInstallPrompt();
// N12·N40: after `load`, a sampled page with Google's tag (every page while
// visits are few, then one in twenty) fetches the speed watcher
// (gameEvents.js startVitalsSample); the rest never download it.
if (document.readyState === "complete") startVitalsSample();
else window.addEventListener("load", () => startVitalsSample(), { once: true });

const paint = () => createRoot(document.getElementById("root"), { onCaughtError: logCaughtRenderError }).render(
  <>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
    {/* What every destructive control asks through (state/confirmAction.js); beside the boundary, whose own screen asks too. */}
    <ConfirmDialog />
  </>,
);

// A Korean page paints now, as it always has. A page in another language
// (`?lang=<code>`, src/locale.js) first takes its dictionary, and paints in
// Korean if that cannot be fetched.
const dictionary = loadLocale();
if (dictionary) dictionary.then(paint, paint);
else paint();
