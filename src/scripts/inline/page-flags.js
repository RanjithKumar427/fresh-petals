(function () {
  var root = document.documentElement;
  root.classList.add("js");
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("motion");
    try {
      if (location.pathname === "/" && !sessionStorage.getItem("fp-studio-visited")) {
        root.classList.add("studio-due");
        setTimeout(function () {
          if (!root.classList.contains("studio-mounted")) root.classList.remove("studio-due");
        }, 3500);
      }
    } catch (e) {}
  }
})();
