"use strict";

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "CodeOrbit Notes REST API",
    version: "2.0.0",
    description: "A notes CRUD API with SQLite persistence, search, filtering, pagination, validation, and Swagger documentation.",
  },
  servers: [{ url: "http://localhost:3000", description: "Local server" }],
  tags: [{ name: "Notes", description: "Note management" }],
  paths: {
    "/api/notes": {
      get: {
        tags: ["Notes"],
        summary: "Search and list notes",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" }, description: "Search title or content" },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 10 } },
          { name: "sort", in: "query", schema: { type: "string", enum: ["newest", "oldest"] } },
        ],
        responses: { 200: { description: "Paginated notes" }, 400: { description: "Invalid query" } },
      },
      post: {
        tags: ["Notes"],
        summary: "Create a note",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/NoteInput" } } } },
        responses: { 201: { description: "Note created" }, 400: { description: "Invalid note" } },
      },
    },
    "/api/notes/{id}": {
      get: { tags: ["Notes"], summary: "Get one note", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Note found" }, 404: { description: "Note not found" } } },
      put: { tags: ["Notes"], summary: "Update a note", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], requestBody: { content: { "application/json": { schema: { $ref: "#/components/schemas/NoteUpdate" } } } }, responses: { 200: { description: "Note updated" }, 400: { description: "Invalid update" }, 404: { description: "Note not found" } } },
      delete: { tags: ["Notes"], summary: "Delete a note", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Note deleted" }, 404: { description: "Note not found" } } },
    },
  },
  components: {
    schemas: {
      NoteInput: {
        type: "object",
        required: ["title", "content"],
        properties: { title: { type: "string", maxLength: 120 }, content: { type: "string", maxLength: 5000 } },
      },
      NoteUpdate: {
        type: "object",
        properties: { title: { type: "string", maxLength: 120 }, content: { type: "string", maxLength: 5000 } },
      },
    },
  },
};
