(() => {
  const THUMB_REGEX =
    /^https?:\/\/i\d*\.ytimg\.com\/vi(?:_webp)?\/([a-zA-Z0-9_-]{11})\/(hqdefault|mqdefault|sddefault|maxresdefault|default|hq720|0)\.(jpg|webp)(?:\?.*)?$/i;

  let isEnabled = true;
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
    return pathname === "/shorts" || pathname.startsWith("/shorts/");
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
      window.location.replace("https://www.youtube.com/");
    }
  }

  function toStartFrameUrl(url) {
    if (!url || typeof url !== "string") return null;
    const match = url.trim().match(THUMB_REGEX);
    if (!match) return null;
    const videoId = match[1];
    return `https://i.ytimg.com/vi/${videoId}/hq1.jpg`;
  }

  function srcsetHasMatch(srcset) {
    if (!srcset || typeof srcset !== "string") return false;
    return srcset.split(",").some((entry) => {
      const candidate = entry.trim().split(/\s+/)[0];
      return Boolean(toStartFrameUrl(candidate));
    });
  }

  function attachFallbackListener(img) {
    if (img.dataset.ytfErrorBound === "1") return;
    img.dataset.ytfErrorBound = "1";
    img.addEventListener("error", () => {
      if (!isEnabled) return;
      if (img.dataset.ytfFallback === "1") return;
      if (img.dataset.ytfOrigSrc) {
        img.dataset.ytfFallback = "1";
        img.src = img.dataset.ytfOrigSrc;
        if (typeof img.dataset.ytfOrigSrcset === "string") {
          img.srcset = img.dataset.ytfOrigSrcset;
        }
      }
    });
  }

  function processImage(img) {
    if (!isEnabled || !(img instanceof HTMLImageElement)) return;
    if (img.dataset.ytfFallback === "1") return;

    const currentSrc = img.getAttribute("src") || "";
    const currentSrcset = img.getAttribute("srcset") || "";
    const rewrittenSrc = toStartFrameUrl(currentSrc);

    if (rewrittenSrc) {
      if (!img.dataset.ytfOrigSrc) {
        img.dataset.ytfOrigSrc = currentSrc;
      }
      if (currentSrcset && typeof img.dataset.ytfOrigSrcset !== "string") {
        img.dataset.ytfOrigSrcset = currentSrcset;
      }
      attachFallbackListener(img);
      if (currentSrc !== rewrittenSrc) {
        img.src = rewrittenSrc;
      }
      if (currentSrcset) {
        img.removeAttribute("srcset");
      }
      return;
    }

    if (currentSrcset && srcsetHasMatch(currentSrcset)) {
      const firstCandidate = currentSrcset.split(",")[0].trim().split(/\s+/)[0];
      const fallbackUrl = toStartFrameUrl(firstCandidate);
      if (fallbackUrl) {
        if (!img.dataset.ytfOrigSrc && currentSrc) {
          img.dataset.ytfOrigSrc = currentSrc;
        }
        if (typeof img.dataset.ytfOrigSrcset !== "string") {
          img.dataset.ytfOrigSrcset = currentSrcset;
        }
        attachFallbackListener(img);
        img.removeAttribute("srcset");
        if (currentSrc !== fallbackUrl) {
          img.src = fallbackUrl;
        }
      }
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
    if (!isEnabled || !(node instanceof Element)) return;

    if (node instanceof HTMLImageElement) {
      processImage(node);
    } else if (node.classList.contains("ytp-cued-thumbnail-overlay-image")) {
      processOverlayElement(node);
    }

    node.querySelectorAll("img").forEach(processImage);
    node.querySelectorAll(".ytp-cued-thumbnail-overlay-image").forEach(processOverlayElement);
  }

  function scanAllThumbnails() {
    if (!isEnabled) return;
    document.querySelectorAll("img").forEach(processImage);
    document.querySelectorAll(".ytp-cued-thumbnail-overlay-image").forEach(processOverlayElement);
  }

  function restoreAllThumbnails() {
    document.querySelectorAll("img[data-ytf-orig-src], img[data-ytf-orig-srcset]").forEach((img) => {
      if (img.dataset.ytfOrigSrc) {
        img.src = img.dataset.ytfOrigSrc;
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

  function setEnabledState(enabled) {
    isEnabled = Boolean(enabled);
    applyRootClass(isEnabled);
    if (isEnabled) {
      checkAndBlockShorts();
      scanAllThumbnails();
    } else {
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
          if (target instanceof HTMLImageElement) {
            if (mutation.attributeName === "src") {
              const currentSrc = target.getAttribute("src") || "";
              if (
                toStartFrameUrl(currentSrc) &&
                !(target.dataset.ytfFallback === "1" && currentSrc === target.dataset.ytfOrigSrc)
              ) {
                delete target.dataset.ytfFallback;
                target.dataset.ytfOrigSrc = currentSrc;
              }
            } else if (mutation.attributeName === "srcset") {
              const currentSrcset = target.getAttribute("srcset") || "";
              if (srcsetHasMatch(currentSrcset)) {
                target.dataset.ytfOrigSrcset = currentSrcset;
              }
            }
            processImage(target);
          } else if (
            target instanceof HTMLElement &&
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

  // Optimistically enable at document_start to avoid flashes, then sync from storage
  applyRootClass(true);
  checkAndBlockShorts();
  startObserver();

  chrome.storage.local.get({ enabled: true }, (data) => {
    setEnabledState(data.enabled);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.enabled) {
      setEnabledState(changes.enabled.newValue);
    }
  });

  window.addEventListener("yt-navigate-start", () => {
    lastHref = window.location.href;
    checkAndBlockShorts();
  });

  window.addEventListener("yt-navigate-finish", () => {
    lastHref = window.location.href;
    checkAndBlockShorts();
    scanAllThumbnails();
  });

  window.addEventListener("popstate", () => {
    lastHref = window.location.href;
    checkAndBlockShorts();
    scanAllThumbnails();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      scanAllThumbnails();
    });
  } else {
    scanAllThumbnails();
  }
})();
