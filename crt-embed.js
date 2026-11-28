"use strict";

// Report the natural layout size only when launched inside the archive CRT.
if (window.parent !== window && new URLSearchParams(location.search).get("crt") === "1") {
  document.documentElement.style.overflow = "hidden";
  document.body.style.minHeight = "0";

  let lastHeight = 0;
  function reportHeight() {
    const body = document.body;
    const height = Math.ceil(Math.max(body.scrollHeight, body.getBoundingClientRect().bottom));
    if (height === lastHeight) return;
    lastHeight = height;
    window.parent.postMessage({ type: "crt-project-size", height }, "*");
  }

  const observer = new ResizeObserver(reportHeight);
  observer.observe(document.body);
  window.addEventListener("load", reportHeight);
  reportHeight();
}
