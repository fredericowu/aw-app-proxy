// Only writer of the framing rules. The popup writes chrome.storage.local;
// this worker reconciles the dynamic rules from it.
import { applyRules, readSettings, KEY_ENABLED, KEY_TOP, KEY_TARGETS } from "./framing.js";

let chain = Promise.resolve();

function reconcile() {
  chain = chain
    .then(async () => applyRules(chrome, await readSettings(chrome.storage.local)))
    .catch((e) => console.error("AW framing reconcile failed", e));
  return chain;
}

chrome.runtime.onInstalled.addListener(reconcile);
chrome.runtime.onStartup.addListener(reconcile);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && [KEY_ENABLED, KEY_TOP, KEY_TARGETS].some((k) => k in changes)) reconcile();
});
// Also on every worker start (idempotent): covers browser updates and a wiped rule set.
reconcile();
