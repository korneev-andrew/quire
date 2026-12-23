/* Apply saved theme, language, and font size before the first paint. */
(function () {
  try {
    var raw = localStorage.getItem("quire:prefs");
    var prefs = raw ? JSON.parse(raw) : {};
    var themes = ["light", "dark", "paper"];
    var langs = ["en", "ru", "es", "de", "fr"];
    var scales = [0.9, 1, 1.15, 1.3];
    var theme = themes.indexOf(prefs.theme) >= 0 ? prefs.theme : "paper";
    var lang = langs.indexOf(prefs.lang) >= 0 ? prefs.lang : "en";
    var scale = scales.indexOf(prefs.scale) >= 0 ? prefs.scale : 1;
    var root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = lang;
    root.style.setProperty("--scale", String(scale));
    root.style.colorScheme = theme === "dark" ? "dark" : "light";
  } catch (error) {
    /* Keep the paper defaults from the HTML if storage is unavailable. */
  }
})();
