function updateBadge(enabled) {
  const isEnabled = Boolean(enabled);
  chrome.action.setBadgeText({ text: isEnabled ? "ON" : "OFF" });
  chrome.action.setBadgeBackgroundColor({
    color: isEnabled ? "#16a34a" : "#dc2626"
  });
}

function syncBadgeFromStorage() {
  chrome.storage.local.get({ enabled: true }, (data) => {
    updateBadge(data.enabled);
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["enabled"], (data) => {
    if (typeof data.enabled === "undefined") {
      chrome.storage.local.set({ enabled: true, disableChallenge: null }, () => {
        updateBadge(true);
      });
    } else {
      updateBadge(data.enabled);
    }
  });
});

chrome.runtime.onStartup.addListener(() => {
  syncBadgeFromStorage();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.enabled) {
    updateBadge(changes.enabled.newValue);
  }
});

syncBadgeFromStorage();
