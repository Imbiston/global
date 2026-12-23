// Creates client/build-inline: a copy of the build where the main JS and CSS
// are inlined into index.html. Useful for hosts whose anti-bot challenge
// answers HTML to <script src> requests (the app then boots from a single
// document). The normal build stays untouched.
//
// Usage: node scripts/inline-build.js

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BUILD = path.join(ROOT, "client", "build");
const OUT = path.join(ROOT, "client", "build-inline");

if (!fs.existsSync(path.join(BUILD, "index.html"))) {
  console.error("No build found. Run `npm run build` in client/ first.");
  process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(BUILD, OUT, { recursive: true });

const indexPath = path.join(OUT, "index.html");
let html = fs.readFileSync(indexPath, "utf8");
let inlinedJs = false;
let inlinedCss = false;

// Main CSS -> <style>
html = html.replace(
  /<link href="([^"]+main\.[a-f0-9]+\.css)" rel="stylesheet">/,
  (match, href) => {
    const file = path.join(OUT, href.replace(/^\//, ""));
    if (!fs.existsSync(file)) return match;
    inlinedCss = true;
    return `<style>${fs.readFileSync(file, "utf8")}</style>`;
  }
);

// Main JS -> <script>…</script>
html = html.replace(
  /<script defer="defer" src="([^"]+main\.[a-f0-9]+\.js)"><\/script>/,
  (match, src) => {
    const file = path.join(OUT, src.replace(/^\//, ""));
    if (!fs.existsSync(file)) return match;
    let js = fs.readFileSync(file, "utf8");
    js = js.replace(/\/\/# sourceMappingURL=.*$/gm, "");
    // Never close the inline script tag from inside the bundle.
    js = js.replace(/<\/script/gi, "<\\/script");
    inlinedJs = true;
    return `<script>${js}</script>`;
  }
);

fs.writeFileSync(indexPath, html);
console.log(
  `build-inline ready (JS inlined: ${inlinedJs}, CSS inlined: ${inlinedCss}) -> ${OUT}`
);
