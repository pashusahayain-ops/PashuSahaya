const fs = require("fs");
const s = fs.readFileSync("src/pages/Landing.jsx", "utf8");
console.log("has data-psl-back:", s.includes('data-psl-back'));
console.log("has prepLoginDoc:", s.includes('prepLoginDoc'));
console.log("psl-back handler:", s.includes('d.type === "psl-back"'));
console.log("count data-psl-back:", (s.match(/data-psl-back/g) || []).length);
