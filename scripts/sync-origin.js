// Keep the server-side SPA shell in sync with the client build.
// The public index.html is removed from the deployed build so direct
// /index.html requests also go through the siteGate Cloud Function.
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "client", "build", "index.html");
const dest = path.join(__dirname, "..", "functions", "origin.html");

if (!fs.existsSync(src)) {
  console.error("Build index.html not found:", src);
  process.exit(1);
}

fs.copyFileSync(src, dest);
fs.unlinkSync(src);
console.log("SPA shell synced to functions/origin.html");
