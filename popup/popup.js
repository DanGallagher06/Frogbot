const releaseButton = document.getElementById("release");
const aiSwitch = document.getElementById("use-ai");
const aiNote = document.getElementById("ai-note");
const shortcutHint = document.getElementById("shortcut");
const message = document.getElementById("message");

const ISSUES = "https://github.com/DanGallagher06/Frogbot/issues/new";
const Modes = globalThis.FrogbotModes;

// ---- The mode switcher (step 25) ----

// A radio group of the modes: click one, or move with the arrow keys (which select, as radios
// do). The choice is remembered (chrome.storage.local "mode", and for this site with per-site
// memory on); Release the frog and the keyboard shortcut both use it.
const modeGroup = document.getElementById("modes");
const modeDesc = document.getElementById("mode-desc");
let tabUrl = "";
let selectedMode = null;

function renderModes(selected) {
  selectedMode = selected;
  modeGroup.replaceChildren();
  for (const mode of Modes.list()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mode";
    button.dataset.mode = mode.id;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(mode.id === selected));
    button.tabIndex = mode.id === selected ? 0 : -1;
    button.innerHTML = mode.icon; // Frogbot's own artwork (shared/modes.js)
    button.append(mode.name);
    button.addEventListener("click", () => selectMode(mode.id, false));
    modeGroup.appendChild(button);
  }
  modeDesc.textContent = Modes.get(selected).description;
}

function selectMode(id, focus) {
  renderModes(id);
  if (focus) modeGroup.querySelector(`[data-mode="${id}"]`).focus();
  Modes.choose(id, tabUrl);
}

modeGroup.addEventListener("keydown", (event) => {
  const ids = Modes.list().map((m) => m.id);
  const current = ids.indexOf(event.target.dataset.mode);
  if (current < 0) return;
  let next = null;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % ids.length;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + ids.length) % ids.length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = ids.length - 1;
  if (next === null) return;
  event.preventDefault();
  selectMode(ids[next], true);
});

// The mode for this tab: per-site memory, the remembered mode or the default mode.
(async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabUrl = (tab && tab.url) || "";
  } catch {
    tabUrl = "";
  }
  const settings = await chrome.storage.local.get(Modes.SETTINGS);
  renderModes(Modes.resolve(settings, tabUrl));
})();

function showMessage(text) {
  message.textContent = text;
  message.hidden = false;
}

// Opens a page in a new tab and closes the popup.
function openTab(url) {
  chrome.tabs.create({ url });
  window.close();
}

// "Use on-device AI": on by default. Being on never downloads anything by itself; the model is
// only downloaded when the user clicks the button on the card.
chrome.storage.local.get({ useAI: true }).then(({ useAI }) => {
  aiSwitch.checked = useAI;
});
aiSwitch.addEventListener("change", () => {
  chrome.storage.local.set({ useAI: aiSwitch.checked });
});

// "Frog speed": the full show (default), or a quick hop with the results straight away.
const speedSelect = document.getElementById("speed");
chrome.storage.local.get({ speed: "full" }).then(({ speed }) => {
  speedSelect.value = speed === "quick" ? "quick" : "full";
});
speedSelect.addEventListener("change", () => {
  chrome.storage.local.set({ speed: speedSelect.value });
});

// Say so when this computer can't run the on-device model (no Summarizer API, or the browser
// reports it unavailable), so the switch doesn't promise something it can't do.
(async () => {
  let state = "unavailable";
  try {
    if ("Summarizer" in self) {
      state = await Summarizer.availability({
        type: "key-points",
        format: "plain-text",
        length: "short",
        expectedInputLanguages: ["en"],
        outputLanguage: "en",
      });
    }
  } catch {
    state = "unavailable";
  }
  aiNote.hidden = state !== "unavailable";
})();

// The shortcut as it's set now (the user can change or remove it), or a way to add one.
chrome.commands.getAll().then((commands) => {
  const command = commands.find((c) => c.name === "release-frog");
  shortcutHint.replaceChildren();
  if (command && command.shortcut) {
    const kbd = document.createElement("kbd");
    kbd.textContent = command.shortcut;
    shortcutHint.append("or press ", kbd);
  } else {
    const link = document.createElement("a");
    link.href = "#";
    link.textContent = "Add a keyboard shortcut";
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openTab("chrome://extensions/shortcuts");
    });
    shortcutHint.append(link);
  }
  shortcutHint.hidden = false;
});

document.getElementById("version").textContent = `v${chrome.runtime.getManifest().version}`;
document.getElementById("help").addEventListener("click", (event) => {
  event.preventDefault();
  openTab(chrome.runtime.getURL("pages/welcome.html"));
});
document.getElementById("report").addEventListener("click", (event) => {
  event.preventDefault();
  openTab(ISSUES);
});

// The same release as the keyboard shortcut (shared/release.js).
releaseButton.addEventListener("click", async () => {
  releaseButton.disabled = true;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // The mode shown here (it's also stored, but the release shouldn't wait on that).
  const { ok, reason } = tab && tab.id !== undefined ? await FrogbotRelease.release(tab.id, selectedMode) : { ok: false };
  if (ok) {
    window.close();
    return;
  }
  if (reason === "pdf") showMessage("Frogbot can't read PDFs yet. Open the HTML version of the page if there is one.");
  // Restricted pages (the browser's own pages, the web store, file:// without access).
  else showMessage("Frogbot can't hop on this page.");
  releaseButton.disabled = false;
});
