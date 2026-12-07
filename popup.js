const WAIT_MS = 30000;
const CODE_LENGTH = 8;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const statusPill = document.getElementById("status-pill");
const viewDisabled = document.getElementById("view-disabled");
const viewEnabledIdle = document.getElementById("view-enabled-idle");
const viewCountdown = document.getElementById("view-countdown");
const viewCode = document.getElementById("view-code");

const btnEnable = document.getElementById("btn-enable");
const btnStartDisable = document.getElementById("btn-start-disable");
const btnCancelCountdown = document.getElementById("btn-cancel-countdown");
const btnCancelCode = document.getElementById("btn-cancel-code");

const countdownSecondsEl = document.getElementById("countdown-seconds");
const progressFillEl = document.getElementById("progress-fill");
const challengeCodeEl = document.getElementById("challenge-code");
const disableForm = document.getElementById("disable-form");
const codeInput = document.getElementById("code-input");
const codeErrorEl = document.getElementById("code-error");

let countdownTimer = null;
let currentState = { enabled: true, disableChallenge: null };
let codeGeneratedForUnlockAt = null;

function generateEightLetterCode() {
  const result = [];
  const buf = new Uint8Array(16);
  while (result.length < CODE_LENGTH) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && result.length < CODE_LENGTH; i++) {
      // Rejection sampling: 234 = 26 * 9, uniform over 0..25
      if (buf[i] < 234) {
        result.push(LETTERS[buf[i] % 26]);
      }
    }
  }
  return result.join("");
}

function stopCountdownTimer() {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function showOnlyView(activeView) {
  [viewDisabled, viewEnabledIdle, viewCountdown, viewCode].forEach((view) => {
    view.classList.toggle("hidden", view !== activeView);
  });
}

function setStatusPill(enabled) {
  if (enabled) {
    statusPill.textContent = "Active";
    statusPill.classList.add("pill-active");
    statusPill.classList.remove("pill-disabled");
  } else {
    statusPill.textContent = "Disabled";
    statusPill.classList.add("pill-disabled");
    statusPill.classList.remove("pill-active");
  }
}

function clearCodeError() {
  codeErrorEl.textContent = "";
  codeErrorEl.classList.add("hidden");
}

function showCodeError(message) {
  codeErrorEl.textContent = message;
  codeErrorEl.classList.remove("hidden");
}

function renderCountdown(challenge) {
  const now = Date.now();
  const remainingMs = Math.max(0, challenge.unlockAt - now);

  if (remainingMs <= 0) {
    stopCountdownTimer();
    ensureCodeAndRender(challenge);
    return;
  }

  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalMs = Math.max(1, challenge.unlockAt - challenge.startedAt);
  const elapsedPct = Math.min(100, Math.max(0, ((now - challenge.startedAt) / totalMs) * 100));

  countdownSecondsEl.textContent = `${remainingSec}s`;
  progressFillEl.style.width = `${elapsedPct.toFixed(1)}%`;
}

function ensureCodeAndRender(challenge) {
  if (!challenge.code) {
    if (codeGeneratedForUnlockAt === challenge.unlockAt) {
      return;
    }
    codeGeneratedForUnlockAt = challenge.unlockAt;
    const freshCode = generateEightLetterCode();
    const updatedChallenge = { ...challenge, code: freshCode };
    chrome.storage.local.set({ disableChallenge: updatedChallenge });
    return;
  }

  showOnlyView(viewCode);
  challengeCodeEl.textContent = challenge.code;
  if (document.activeElement !== codeInput) {
    codeInput.focus();
  }
}

function renderState(state) {
  currentState = {
    enabled: Boolean(state.enabled),
    disableChallenge: state.disableChallenge || null
  };

  setStatusPill(currentState.enabled);

  if (!currentState.enabled) {
    stopCountdownTimer();
    codeGeneratedForUnlockAt = null;
    clearCodeError();
    codeInput.value = "";
    showOnlyView(viewDisabled);
    return;
  }

  const challenge = currentState.disableChallenge;
  if (!challenge) {
    stopCountdownTimer();
    codeGeneratedForUnlockAt = null;
    clearCodeError();
    codeInput.value = "";
    showOnlyView(viewEnabledIdle);
    return;
  }

  if (Date.now() < challenge.unlockAt) {
    showOnlyView(viewCountdown);
    renderCountdown(challenge);
    stopCountdownTimer();
    countdownTimer = setInterval(() => {
      renderCountdown(challenge);
    }, 200);
  } else {
    stopCountdownTimer();
    ensureCodeAndRender(challenge);
  }
}

function cancelDisableChallenge() {
  stopCountdownTimer();
  codeGeneratedForUnlockAt = null;
  clearCodeError();
  codeInput.value = "";
  chrome.storage.local.set({ disableChallenge: null });
}

btnEnable.addEventListener("click", () => {
  stopCountdownTimer();
  codeGeneratedForUnlockAt = null;
  chrome.storage.local.set({ enabled: true, disableChallenge: null });
});

btnStartDisable.addEventListener("click", () => {
  const now = Date.now();
  codeGeneratedForUnlockAt = null;
  clearCodeError();
  codeInput.value = "";
  chrome.storage.local.set({
    disableChallenge: {
      startedAt: now,
      unlockAt: now + WAIT_MS,
      code: null
    }
  });
});

btnCancelCountdown.addEventListener("click", cancelDisableChallenge);
btnCancelCode.addEventListener("click", cancelDisableChallenge);

// Prevent copying the displayed challenge code and pasting into the input
challengeCodeEl.addEventListener("copy", (e) => e.preventDefault());
codeInput.addEventListener("paste", (e) => e.preventDefault());
codeInput.addEventListener("drop", (e) => e.preventDefault());

codeInput.addEventListener("input", () => {
  clearCodeError();
});

disableForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const challenge = currentState.disableChallenge;
  if (!challenge || !challenge.code || Date.now() < challenge.unlockAt) {
    return;
  }

  const entered = codeInput.value.trim().toUpperCase();
  if (entered.length !== CODE_LENGTH || entered !== challenge.code) {
    showCodeError("Code does not match. Please type all 8 letters carefully.");
    codeInput.focus();
    codeInput.select();
    return;
  }

  stopCountdownTimer();
  codeGeneratedForUnlockAt = null;
  clearCodeError();
  codeInput.value = "";
  chrome.storage.local.set({ enabled: false, disableChallenge: null });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  chrome.storage.local.get({ enabled: true, disableChallenge: null }, (data) => {
    renderState(data);
  });
});

chrome.storage.local.get({ enabled: true, disableChallenge: null }, (data) => {
  renderState(data);
});
