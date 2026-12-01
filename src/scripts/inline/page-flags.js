(function () {
  var root = document.documentElement;
  root.classList.add("js");
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("motion");
    // Homepage entrance haze (HomeCarousel.astro): due until it has played in
    // this tab session. Only the homepage has a .hero__haze to show.
    try {
      if (sessionStorage.getItem("fp-hero-entrance") !== "1") root.classList.add("hero-intro");
    } catch (e) {}
  }
})();
