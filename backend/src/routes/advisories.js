const express = require("express");
const router = express.Router();
const db = require("../db");
const { authRequired, roleRequired } = require("../middleware/auth");

router.get("/", authRequired, (req, res) => {
  res.json(db.prepare("SELECT * FROM advisories ORDER BY id DESC").all());
});

router.post("/", authRequired, roleRequired("GOVERNMENT"), (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.message) return res.status(400).json({ error: "title and message required" });
  const info = db.prepare("INSERT INTO advisories (title, message, created_by) VALUES (?,?,?)")
    .run(b.title, b.message, req.user.id);
  res.status(201).json(db.prepare("SELECT * FROM advisories WHERE id = ?").get(info.lastInsertRowid));
});

module.exports = router;