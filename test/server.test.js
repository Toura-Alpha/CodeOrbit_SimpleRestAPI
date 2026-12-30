"use strict";

process.env.DB_PATH = "/tmp/codeorbit-rest-api-test.db";
process.env.NODE_ENV = "test";

const fs = require("fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const supertest = require("supertest");

try { fs.rmSync("/tmp/codeorbit-rest-api-test.db", { force: true }); } catch (_) {}

const app = require("../server");
const request = supertest(app);

let createdId;

test("health endpoint and API documentation", async () => {
  const health = await request.get("/");
  assert.equal(health.status, 200);
  assert.match(health.body.message, /running/i);

  const openApi = await request.get("/openapi.json");
  assert.equal(openApi.status, 200);
  assert.equal(openApi.body.openapi, "3.0.3");
});

test("seeds notes and supports pagination", async () => {
  const response = await request.get("/api/notes?page=1&limit=2&sort=oldest");
  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 2);
  assert.equal(response.body.pagination.limit, 2);
  assert.equal(response.body.pagination.total, 3);
  assert.equal(response.body.pagination.hasNextPage, true);
});

test("creates, reads, updates, searches, and deletes a note", async () => {
  const created = await request.post("/api/notes").send({
    title: "Automated test note",
    content: "This note verifies the upgraded SQLite API.",
  });
  assert.equal(created.status, 201);
  createdId = created.body.data.id;
  assert.ok(created.headers["x-request-id"]);

  const fetched = await request.get(`/api/notes/${createdId}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.data.title, "Automated test note");

  const updated = await request.put(`/api/notes/${createdId}`).send({
    title: "Automated test note (updated)",
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.title, "Automated test note (updated)");

  const searched = await request.get("/api/notes?q=SQLite&sort=newest");
  assert.equal(searched.status, 200);
  assert.equal(searched.body.pagination.total, 1);

  const deleted = await request.delete(`/api/notes/${createdId}`);
  assert.equal(deleted.status, 200);

  const missing = await request.get(`/api/notes/${createdId}`);
  assert.equal(missing.status, 404);
});

test("validates fields, query parameters, JSON, and routes", async () => {
  const empty = await request.post("/api/notes").send({ title: "", content: "" });
  assert.equal(empty.status, 400);

  const unknownField = await request.post("/api/notes").send({ title: "Valid", content: "Valid", extra: true });
  assert.equal(unknownField.status, 400);

  const badQuery = await request.get("/api/notes?sort=popular");
  assert.equal(badQuery.status, 400);

  const malformed = await request.post("/api/notes").set("Content-Type", "application/json").send('{bad json');
  assert.equal(malformed.status, 400);

  const route = await request.get("/api/not-a-route");
  assert.equal(route.status, 404);
});

process.on("exit", () => {
  app.closeDatabase();
  fs.rmSync("/tmp/codeorbit-rest-api-test.db", { force: true });
  fs.rmSync("/tmp/codeorbit-rest-api-test.db-wal", { force: true });
  fs.rmSync("/tmp/codeorbit-rest-api-test.db-shm", { force: true });
});
