// The installed app on Android (a WebAPK that Chrome mints from
// public/manifest.webmanifest) is rebuilt whenever Chrome sees the manifest's
// identity, name, colours, start/scope or icon bytes change. Each rebuild is
// an install through the Play Store, and a phone that is mid-update can open
// the app's splash and then send the player to the store for Chrome
// (Galaxy A32, 2026-12-01). So these fields change only on purpose: a change
// here must also update this pin, in the same PR, with the reason.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));

const PINNED = {
  id: "/",
  start_url: "/",
  scope: "/",
  display: "standalone",
  name: "CRITICAL POINT 임계점",
  short_name: "임계점",
  background_color: "#e9e2d2",
  theme_color: "#e9e2d2",
};

// sha256 of each icon file as of 2026-11-17 (icon-version, the GAUGE logo).
const ICONS = {
  "/icons/icon-192-v2.png": "e75329d4a10b10ef70602498fc879b43751c3ea017346709a6f9062598f9575d",
  "/icons/icon-512-v2.png": "acabfbe67e77405e4143e1d0e97ebdf83e45a44fe2fb2a2c8157f5d24f8ee69d",
  "/icons/icon-maskable-512-v2.png": "5ec606af83e204083b3d7a6c2f8421f414023a6240f40e7339b4a650258caa97",
};

test("the installed app's identity fields stay as pinned", () => {
  for (const [key, value] of Object.entries(PINNED)) {
    assert.equal(manifest[key], value, `manifest ${key} changed: this rebuilds every installed app`);
  }
});

test("the manifest's icons are the pinned files, byte for byte", () => {
  assert.deepEqual(manifest.icons.map((icon) => icon.src).sort(), Object.keys(ICONS).sort());
  for (const [src, sha] of Object.entries(ICONS)) {
    const bytes = readFileSync(`public${src}`);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha, `${src} changed: rename it (-v3) and update this pin on purpose`);
  }
});
