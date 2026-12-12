const fs = require("fs");
const s = fs.readFileSync("src/pages/Landing.jsx", "utf8");
const j = s.indexOf("AI_SPAM = [");
console.log(s.slice(j, j + 900));
