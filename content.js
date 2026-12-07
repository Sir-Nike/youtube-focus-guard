(() => {
  const THUMB_REGEX =
    /^https?:\/\/i\d*\.ytimg\.com\/vi(?:_webp)?\/([a-zA-Z0-9_-]{11})\/(hqdefault|mqdefault|sddefault|maxresdefault|default|hq720|0)\.(jpg|webp)(?:\?.*)?$/i;

  let isEnabled = false;
  let hasLoadedState = false;
  let lastHref = window.location.href;
  let observer = null;

  function applyRootClass(enabled) {
    const root = document.documentElement;
    if (!root) return;
    if (enabled) {
      root.classList.add("ytf-enabled");
    } else {
      root.classList.remove("ytf-enabled");
    }
  }

  function isShortsPath(pathname) {
    const normalized = pathname.toLowerCase();
    return normalized === "/shorts" || normalized.startsWith("/shorts/");
  }

  function checkAndBlockShorts() {
    if (!isEnabled) return;
    if (isShortsPath(window.location.pathname)) {
      document.querySelectorAll("video").forEach((video) => {
        try {
          video.pause();
        } catch (_) {
          // Ignore media pause errors during redirect
        }
      });
      window.location.replace(`${window.location.origin}/`);
    }
  }

  function toStartFrameUrl(url) {
    if (!url || typeof url !== "string" || !url.includes("ytimg.com/vi")) return null;
    const match = url.trim().match(THUMB_REGEX);
    if (!match) return null;
    const videoId = match[1];
    return `https://i.ytimg.com/vi/${videoId}/hq1.jpg`;
  }

  function getStartFrameFromSrcset(srcset) {
    if (!srcset || typeof srcset !== "string") return null;
    for (const entry of srcset.split(",")) {
      const candidate = entry.trim().split(/\s+/)[0];
      const match = toStartFrameUrl(candidate);
      if (match) return match;
    }
    return null;
  }

  function onImageError(event) {
    if (!isEnabled) return;
    const img = event.target;
    if (!img || img.nodeType !== 1 || img.tagName !== "IMG") return;
    if (img.dataset.ytfFallback === "1") return;
    const hasOrigSrc = typeof img.dataset.ytfOrigSrc === "string";
    const hasOrigSrcset = typeof img.dataset.ytfOrigSrcset === "string";
    if (hasOrigSrc || hasOrigSrcset) {
      img.dataset.ytfFallback = "1";
      if (hasOrigSrc) {
        if (img.dataset.ytfOrigSrc) {
          img.src = img.dataset.ytfOrigSrc;
        } else {
          img.removeAttribute("src");
        }
      }
      if (hasOrigSrcset) {
        img.srcset = img.dataset.ytfOrigSrcset;
      }
    }
  }

  function processImage(img) {
    if (!isEnabled || !img || img.nodeType !== 1 || img.tagName !== "IMG") return;
    if (img.dataset.ytfFallback === "1") return;

    const currentSrc = img.getAttribute("src") || "";
    const currentSrcset = img.getAttribute("srcset") || "";
    const rewrittenUrl = toStartFrameUrl(currentSrc) || getStartFrameFromSrcset(currentSrcset);
    if (!rewrittenUrl) return;

    if (typeof img.dataset.ytfOrigSrc !== "string") {
      img.dataset.ytfOrigSrc = currentSrc;
    }
    if (currentSrcset && typeof img.dataset.ytfOrigSrcset !== "string") {
      img.dataset.ytfOrigSrcset = currentSrcset;
    }

    if (currentSrc !== rewrittenUrl) {
      img.src = rewrittenUrl;
    }
    if (currentSrcset) {
      img.removeAttribute("srcset");
    }
  }

  function extractBgUrl(bgValue) {
    if (!bgValue || typeof bgValue !== "string") return null;
    const match = bgValue.match(/url\((['"]?)(.*?)\1\)/i);
    return match ? match[2] : null;
  }

  function processOverlayElement(el) {
    if (!isEnabled || !(el instanceof HTMLElement)) return;
    if (!el.classList.contains("ytp-cued-thumbnail-overlay-image")) return;

    const bgValue = el.style.backgroundImage;
    if (!bgValue) return;

    const url = extractBgUrl(bgValue);
    const rewritten = toStartFrameUrl(url);
    if (!rewritten) return;

    if (!el.dataset.ytfOrigBg) {
      el.dataset.ytfOrigBg = bgValue;
    }
    const nextBg = `url("${rewritten}")`;
    if (el.style.backgroundImage !== nextBg) {
      el.style.backgroundImage = nextBg;
    }
  }

  function processNode(node) {
    if (!isEnabled || !node || node.nodeType !== 1) return;

    if (node.tagName === "IMG") {
      processImage(node);
      return;
    }
    if (node.classList.contains("ytp-cued-thumbnail-overlay-image")) {
      processOverlayElement(node);
      return;
    }
    if (node.childElementCount === 0) return;

    const imgs = node.getElementsByTagName("img");
    for (let i = 0; i < imgs.length; i++) {
      processImage(imgs[i]);
    }
    const overlays = node.getElementsByClassName("ytp-cued-thumbnail-overlay-image");
    for (let i = 0; i < overlays.length; i++) {
      processOverlayElement(overlays[i]);
    }
  }

  function scanAllThumbnails() {
    if (!isEnabled) return;
    const imgs = document.getElementsByTagName("img");
    for (let i = 0; i < imgs.length; i++) {
      processImage(imgs[i]);
    }
    const overlays = document.getElementsByClassName("ytp-cued-thumbnail-overlay-image");
    for (let i = 0; i < overlays.length; i++) {
      processOverlayElement(overlays[i]);
    }
  }

  function restoreAllThumbnails() {
    document.querySelectorAll("img[data-ytf-orig-src], img[data-ytf-orig-srcset]").forEach((img) => {
      if (typeof img.dataset.ytfOrigSrc === "string") {
        if (img.dataset.ytfOrigSrc) {
          img.src = img.dataset.ytfOrigSrc;
        } else {
          img.removeAttribute("src");
        }
      }
      if (typeof img.dataset.ytfOrigSrcset === "string") {
        img.srcset = img.dataset.ytfOrigSrcset;
      }
      delete img.dataset.ytfOrigSrc;
      delete img.dataset.ytfOrigSrcset;
      delete img.dataset.ytfFallback;
    });

    document.querySelectorAll(".ytp-cued-thumbnail-overlay-image[data-ytf-orig-bg]").forEach((el) => {
      el.style.backgroundImage = el.dataset.ytfOrigBg;
      delete el.dataset.ytfOrigBg;
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function setEnabledState(enabled) {
    isEnabled = Boolean(enabled);
    applyRootClass(isEnabled);
    if (isEnabled) {
      startObserver();
      checkAndBlockShorts();
      scanAllThumbnails();
    } else {
      stopObserver();
      restoreAllThumbnails();
    }
  }

  function startObserver() {
    if (observer || !document.documentElement) return;
    observer = new MutationObserver((mutations) => {
      if (window.location.href !== lastHref) {
        lastHref = window.location.href;
        checkAndBlockShorts();
      }
      if (!isEnabled) return;

      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const added of mutation.addedNodes) {
            processNode(added);
          }
        } else if (mutation.type === "attributes") {
          const target = mutation.target;
          if (!target || target.nodeType !== 1) continue;
          if (target.tagName === "IMG") {
            if (mutation.attributeName === "src") {
              const currentSrc = target.getAttribute("src") || "";
              if (
                toStartFrameUrl(currentSrc) &&
                !(target.dataset.ytfFallback === "1" && currentSrc === target.dataset.ytfOrigSrc)
              ) {
                delete target.dataset.ytfFallback;
                target.dataset.ytfOrigSrc = currentSrc;
                if (!target.getAttribute("srcset")) {
                  delete target.dataset.ytfOrigSrcset;
                }
              }
            } else if (mutation.attributeName === "srcset") {
              const currentSrcset = target.getAttribute("srcset") || "";
              if (
                getStartFrameFromSrcset(currentSrcset) &&
                !(target.dataset.ytfFallback === "1" && currentSrcset === target.dataset.ytfOrigSrcset)
              ) {
                delete target.dataset.ytfFallback;
                target.dataset.ytfOrigSrcset = currentSrcset;
                if (!toStartFrameUrl(target.getAttribute("src") || "")) {
                  delete target.dataset.ytfOrigSrc;
                }
              }
            }
            processImage(target);
          } else if (
            mutation.attributeName === "style" &&
            target.classList.contains("ytp-cued-thumbnail-overlay-image")
          ) {
            const bgUrl = extractBgUrl(target.style.backgroundImage);
            if (toStartFrameUrl(bgUrl)) {
              target.dataset.ytfOrigBg = target.style.backgroundImage;
            }
            processOverlayElement(target);
          }
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "srcset", "style"]
    });
  }

  // Optimistically hide Shorts/recommendations via CSS at document_start to avoid flashes,
  // but wait for stored state before performing redirects or DOM rewrites.
  applyRootClass(true);
  document.addEventListener("error", onImageError, true);

  chrome.storage.local.get({ enabled: true }, (data) => {
    hasLoadedState = true;
    setEnabledState(data.enabled);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.enabled) {
      hasLoadedState = true;
      setEnabledState(changes.enabled.newValue);
    }
  });

  window.addEventListener("yt-navigate-start", () => {
    lastHref = window.location.href;
    if (!hasLoadedState) return;
    checkAndBlockShorts();
  });

  window.addEventListener("yt-navigate-finish", () => {
    lastHref = window.location.href;
    if (!hasLoadedState) return;
    checkAndBlockShorts();
    scanAllThumbnails();
  });

  window.addEventListener("popstate", () => {
    lastHref = window.location.href;
    if (!hasLoadedState) return;
    checkAndBlockShorts();
    scanAllThumbnails();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (!hasLoadedState) return;
      if (isEnabled) {
        startObserver();
        scanAllThumbnails();
      }
    });
  }
})();
