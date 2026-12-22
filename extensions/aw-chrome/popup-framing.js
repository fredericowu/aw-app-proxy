// Framing section of the popup. Writes storage only; background.js applies rules.
import {
  buildRules, normalizeDomains, KEY_ENABLED, KEY_TOP, KEY_TARGETS, DEFAULT_TOP_DOMAINS,
  RULE_ID_MIN, RULE_ID_MAX,
} from "./framing.js";

const $ = (id) => document.getElementById(id);
const toggle = $("fr-enabled");
const topEl = $("fr-top");
const targetsEl = $("fr-targets");
const stateEl = $("fr-state");

async function load() {
  const s = await chrome.storage.local.get([KEY_ENABLED, KEY_TOP, KEY_TARGETS]);
  toggle.checked = s[KEY_ENABLED] === undefined ? true : s[KEY_ENABLED] === true;
  topEl.value = (s[KEY_TOP] === undefined ? DEFAULT_TOP_DOMAINS : s[KEY_TOP]).join(", ");
  targetsEl.value = (s[KEY_TARGETS] || []).join(", ");
  await render();
}

async function render() {
  const built = buildRules({
    enabled: toggle.checked,
    topDomains: topEl.value,
    targetDomains: targetsEl.value,
  });
  // Give background.js a moment after a save, then show what is really installed.
  const rules = (await chrome.declarativeNetRequest.getDynamicRules())
    .filter((r) => r.id >= RULE_ID_MIN && r.id <= RULE_ID_MAX);
  stateEl.className = "status" + (built.error ? " error" : rules.length ? " success" : "");
  stateEl.textContent = built.error
    ? `${built.error} (${rules.length} rules active)`
    : toggle.checked
      ? `Framing on: ${rules.length} rules active`
      : "Framing off: no rules active";
}

async function save() {
  const top = normalizeDomains(topEl.value);
  const targets = normalizeDomains(targetsEl.value);
  // Store raw text tokens when invalid so buildRules() fails closed and shows the error.
  await chrome.storage.local.set({
    [KEY_ENABLED]: toggle.checked,
    [KEY_TOP]: top.invalid.length ? topEl.value.split(/[\s,;]+/).filter(Boolean) : top.domains,
    [KEY_TARGETS]: targets.invalid.length ? targetsEl.value.split(/[\s,;]+/).filter(Boolean) : targets.domains,
  });
  setTimeout(render, 250);
}

for (const el of [toggle, topEl, targetsEl]) el.addEventListener("change", save);
load();
