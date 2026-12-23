(function () {
  if (location.hostname !== "functionhx.github.io") return;
  document.querySelectorAll("[data-academic-github]").forEach((link) => {
    if (link.dataset.academicGithub) link.href = link.dataset.academicGithub;
  });
})();
