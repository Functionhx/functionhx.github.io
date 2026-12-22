/* Scroll state for the Chinese Function shell; pages render immediately without artificial reveal delays. */
(() => {
  "use strict";
  const root = document.documentElement;
  let frame = 0;
  const updateHeader = () => {
    const scrolled = String(window.scrollY > 24);
    if (root.dataset.functionScrolled !== scrolled) root.dataset.functionScrolled = scrolled;
    frame = 0;
  };
  const scheduleUpdate = () => {
    if (!frame) frame = requestAnimationFrame(updateHeader);
  };
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate, { passive: true });
  window.addEventListener("pageshow", updateHeader);
  updateHeader();
})();
