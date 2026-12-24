// Applies the saved theme before React renders to avoid a flash.
(function () {
  try {
    var pref = localStorage.getItem("Global:theme") || "dark";
    var dark =
      pref === "dark" ||
      (pref === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.documentElement.style.backgroundColor = dark
      ? "#0d1117"
      : "#ffffff";
  } catch (e) {
    // Ignore storage errors.
  }
})();
