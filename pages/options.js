// The options page: the modes' settings (the default mode, per-site memory and suggestions), the
// developer setting "Show what Frogbot reads" (stored as `debug`, read when the frog is
// released), the current shortcut and the version.
const Modes = globalThis.FrogbotModes;
const debugBox = document.getElementById("debug");

// ---- Modes (step 25) ----

const defaultSelect = document.getElementById("default-mode");
const perSiteBox = document.getElementById("mode-per-site");
const suggestBox = document.getElementById("suggest-modes");
const sitesCount = document.getElementById("sites-count");
const clearSites = document.getElementById("clear-sites");
const sitesStatus = document.getElementById("sites-status");

for (const mode of Modes.list()) {
  const option = document.createElement("option");
  option.value = mode.id;
  option.textContent = `${mode.name}: ${mode.description}`;
  defaultSelect.appendChild(option);
}

function showSites(siteModes) {
  const n = Object.keys(siteModes || {}).length;
  sitesCount.textContent = n ? `${n} site${n === 1 ? "" : "s"} remembered.` : "No sites remembered.";
  clearSites.disabled = n === 0;
}

chrome.storage.local.get(Modes.SETTINGS).then((s) => {
  defaultSelect.value = Modes.exists(s.defaultMode) ? s.defaultMode : Modes.DEFAULT;
  perSiteBox.checked = s.modePerSite;
  suggestBox.checked = s.suggestModes !== false;
  showSites(s.siteModes);
});
// A new default mode is also the current one, so it takes effect straight away.
defaultSelect.addEventListener("change", () => {
  chrome.storage.local.set({ defaultMode: defaultSelect.value, mode: defaultSelect.value });
});
perSiteBox.addEventListener("change", () => {
  chrome.storage.local.set({ modePerSite: perSiteBox.checked });
});
suggestBox.addEventListener("change", () => {
  chrome.storage.local.set({ suggestModes: suggestBox.checked });
});
clearSites.addEventListener("click", async () => {
  await chrome.storage.local.set({ siteModes: {} });
  showSites({});
  sitesStatus.textContent = "Cleared.";
  setTimeout(() => (sitesStatus.textContent = ""), 1600);
});
// Kept up to date while the page is open (a mode picked in the popup adds a site).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.siteModes) showSites(changes.siteModes.newValue);
});

chrome.storage.local.get({ debug: false }).then(({ debug }) => {
  debugBox.checked = debug;
});
debugBox.addEventListener("change", () => {
  chrome.storage.local.set({ debug: debugBox.checked });
});

document.querySelector(".version").textContent = `Version ${chrome.runtime.getManifest().version}`;

chrome.commands.getAll().then((commands) => {
  const command = commands.find((c) => c.name === "release-frog");
  const text = document.getElementById("shortcut-text");
  if (command && command.shortcut) text.querySelector(".shortcut").textContent = command.shortcut;
  else text.textContent = "No shortcut is set for releasing the frog.";
});

// Browser pages can't be linked to directly; extensions can open them in a tab.
document.getElementById("shortcuts-link").addEventListener("click", (event) => {
  event.preventDefault();
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});
