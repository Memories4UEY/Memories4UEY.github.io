/* Runs before first paint: marks the page as script-enabled and shows the intro cover.
   A fail-safe removes the cover even if the main script never starts. */
(function () {
  var r = document.documentElement;
  r.classList.add('js', 'is-loading');
  setTimeout(function () { r.classList.remove('is-loading'); }, 7000);
})();
