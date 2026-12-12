const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, roleRequired } = require("../middleware/auth");

router.get("/", authRequired, (req, res) => {
  res.json(db.prepare("SELECT * FROM ledger ORDER BY id DESC").all());
});

router.post("/", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.species || !b.location) return res.status(400).json({ error: "species and location required" });
  const rn = b.report_number || `REP-${Date.now()}`;
  const info = db.prepare("INSERT INTO ledger (report_number, rescue_op, species, location, outcome, disposition) VALUES (?,?,?,?,?,?)")
    .run(rn, b.rescue_op || null, b.species, b.location, b.outcome || null, b.disposition || "Closed");
  res.status(201).json(db.prepare("SELECT * FROM ledger WHERE id = ?").get(info.lastInsertRowid));
});

module.exports = router;