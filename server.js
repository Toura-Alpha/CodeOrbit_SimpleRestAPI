"use strict";

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const swaggerUi = require("swagger-ui-express");
const openApi = require("./openapi");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "notes.db");
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_notes_updatedAt ON notes(updatedAt);
`);

function migrateSeedNotes() {
  const count = db.prepare("SELECT COUNT(*) AS count FROM notes").get().count;
  if (count > 0) return;

  const seedPath = path.join(__dirname, "data.json");
  if (!fs.existsSync(seedPath)) return;

  const seeds = JSON.parse(fs.readFileSync(seedPath, "utf-8"));
  const insert = db.prepare("INSERT OR IGNORE INTO notes (id, title, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)");
  const transaction = db.transaction((notes) => {
    for (const note of notes) {
      insert.run(note.id, note.title, note.content, note.createdAt, note.updatedAt);
    }
  });
  transaction(seeds);
}

migrateSeedNotes();

app.use(cors({
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Origin is not allowed by CORS policy"));
    }
  },
}));
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(JSON.stringify({
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    }));
  });
  next();
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApi));
app.get("/openapi.json", (req, res) => res.json(openApi));

app.get("/", (req, res) => {
  res.status(200).json({
    message: "CodeOrbit Notes REST API is running.",
    documentation: "/docs",
    endpoints: {
      getAllNotes: "GET /api/notes",
      getNoteById: "GET /api/notes/:id",
      createNote: "POST /api/notes",
      updateNote: "PUT /api/notes/:id",
      deleteNote: "DELETE /api/notes/:id",
    },
  });
});

function badRequest(res, message) {
  return res.status(400).json({ error: "Bad Request", message });
}

function validateText(fieldName, value, { required = false } = {}) {
  if (value === undefined) return required ? `${fieldName} is required.` : null;
  if (typeof value !== "string") return `${fieldName} must be a string.`;
  const trimmed = value.trim();
  if (!trimmed) return `${fieldName} must be a non-empty string.`;
  if (trimmed.length > (fieldName === "title" ? 120 : 5000)) {
    return `${fieldName} must not exceed ${fieldName === "title" ? 120 : 5000} characters.`;
  }
  return null;
}

app.get("/api/notes", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const sort = req.query.sort === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  if (req.query.page !== undefined && !/^\d+$/.test(String(req.query.page))) {
    return badRequest(res, "page must be a positive integer.");
  }
  if (req.query.limit !== undefined && !/^\d+$/.test(String(req.query.limit))) {
    return badRequest(res, "limit must be a positive integer.");
  }
  if (req.query.sort !== undefined && !["newest", "oldest"].includes(req.query.sort)) {
    return badRequest(res, "sort must be 'newest' or 'oldest'.");
  }

  const where = q ? "WHERE title LIKE ? OR content LIKE ?" : "";
  const params = q ? [`%${q}%`, `%${q}%`] : [];
  const count = db.prepare(`SELECT COUNT(*) AS total FROM notes ${where}`).get(...params);
  const order = sort === "oldest" ? "ASC" : "DESC";
  const data = db.prepare(`
    SELECT id, title, content, createdAt, updatedAt
    FROM notes ${where}
    ORDER BY createdAt ${order}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  const totalPages = Math.ceil(count.total / limit);
  return res.status(200).json({
    data,
    pagination: {
      page,
      limit,
      total: count.total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  });
});

app.get("/api/notes/:id", (req, res) => {
  const note = db.prepare("SELECT * FROM notes WHERE id = ?").get(req.params.id);
  if (!note) {
    return res.status(404).json({ error: "Not Found", message: `No note found with id '${req.params.id}'.` });
  }
  return res.status(200).json({ data: note });
});

app.post("/api/notes", (req, res) => {
  const { title, content } = req.body || {};
  const titleError = validateText("title", title, { required: true });
  if (titleError) return badRequest(res, titleError);
  const contentError = validateText("content", content, { required: true });
  if (contentError) return badRequest(res, contentError);

  const unknown = Object.keys(req.body || {}).filter((key) => !["title", "content"].includes(key));
  if (unknown.length) return badRequest(res, `Unknown field(s): ${unknown.join(", ")}.`);

  const now = new Date().toISOString();
  const note = { id: crypto.randomUUID(), title: title.trim(), content: content.trim(), createdAt: now, updatedAt: now };
  db.prepare("INSERT INTO notes (id, title, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)")
    .run(note.id, note.title, note.content, note.createdAt, note.updatedAt);

  return res.status(201).json({ message: "Note created successfully.", data: note });
});

app.put("/api/notes/:id", (req, res) => {
  const { title, content } = req.body || {};
  if (title === undefined && content === undefined) {
    return badRequest(res, "Provide at least one field to update: 'title' or 'content'.");
  }

  const unknown = Object.keys(req.body || {}).filter((key) => !["title", "content"].includes(key));
  if (unknown.length) return badRequest(res, `Unknown field(s): ${unknown.join(", ")}.`);

  if (title !== undefined) {
    const titleError = validateText("title", title);
    if (titleError) return badRequest(res, titleError);
  }
  if (content !== undefined) {
    const contentError = validateText("content", content);
    if (contentError) return badRequest(res, contentError);
  }

  const existing = db.prepare("SELECT * FROM notes WHERE id = ?").get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: "Not Found", message: `No note found with id '${req.params.id}'.` });
  }

  const updated = {
    ...existing,
    title: title !== undefined ? title.trim() : existing.title,
    content: content !== undefined ? content.trim() : existing.content,
    updatedAt: new Date().toISOString(),
  };
  db.prepare("UPDATE notes SET title = ?, content = ?, updatedAt = ? WHERE id = ?")
    .run(updated.title, updated.content, updated.updatedAt, req.params.id);

  return res.status(200).json({ message: "Note updated successfully.", data: updated });
});

app.delete("/api/notes/:id", (req, res) => {
  const note = db.prepare("SELECT * FROM notes WHERE id = ?").get(req.params.id);
  if (!note) {
    return res.status(404).json({ error: "Not Found", message: `No note found with id '${req.params.id}'.` });
  }
  db.prepare("DELETE FROM notes WHERE id = ?").run(req.params.id);
  return res.status(200).json({ message: "Note deleted successfully.", data: note });
});

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not Found", message: `Route ${req.method} ${req.originalUrl} does not exist.` });
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Bad Request", message: "Invalid JSON payload. Please check your request syntax." });
  }
  if (err.message && err.message.includes("CORS policy")) {
    return res.status(403).json({ error: "Forbidden", message: err.message });
  }
  console.error("Unhandled server error:", err);
  return res.status(err.status || 500).json({
    error: "Internal Server Error",
    message: process.env.NODE_ENV === "production" ? "An unexpected error occurred." : err.message,
  });
});

app.closeDatabase = () => db.close();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CodeOrbit Notes REST API listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
