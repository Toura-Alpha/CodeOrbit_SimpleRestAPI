# CodeOrbit_SimpleRestAPI

A clean, well-documented **Notes RESTful API** built with **Node.js** and **Express.js**, using SQLite for data storage. This is an upgraded version that includes search, pagination, sorting, validation, request logging, CORS configuration, and Swagger documentation. Created as **Task 3** for the **CodeOrbit Tech 1-Month Full Stack Development Internship**.

## Project Structure

```text
CodeOrbit_SimpleRestAPI/
├── package.json             # Dependencies (express, cors) & devDependencies (nodemon)
├── server.js                # Express app, routes, validation, 404 & global error handler
├── notes.db                 # SQLite database file
├── postman_collection.json  # Ready-to-import Postman v2.1 collection
└── README.md                # Setup and API documentation
```

## Setup Instructions

1. Navigate into the project directory:
   ```bash
   cd CodeOrbit_SimpleRestAPI
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
4. Update the `.env` file if necessary (e.g., change `PORT` or `DB_PATH`).
5. Start the server:
   - Production mode:
     ```bash
     npm start
     ```
   - Development mode (auto-reloads with `nodemon`):
     ```bash
     npm run dev
     ```
6. The API will run on `http://localhost:3000` (override with `PORT` environment variable if needed).

## API Endpoints

| Method | Endpoint | Description | Success Status | Error Statuses |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/notes` | Retrieve all notes | `200 OK` | `500` |
| `GET` | `/api/notes/:id` | Retrieve a single note by ID | `200 OK` | `404 Not Found` |
| `POST` | `/api/notes` | Create a new note (`title`, `content` required) | `201 Created` | `400 Bad Request` |
| `PUT` | `/api/notes/:id` | Update an existing note's `title` and/or `content` | `200 OK` | `400`, `404` |
| `DELETE` | `/api/notes/:id` | Delete a note by ID | `200 OK` | `404 Not Found` |
| `GET` | `/docs` | Interactive Swagger UI | `200 OK` | `500` |
| `GET` | `/openapi.json` | OpenAPI 3 specification | `200 OK` | `500` |

## Query Parameters

- `q`: Search term for note title and content.
- `page`: Page number for pagination (positive integer).
- `limit`: Number of notes per page (1 to 100).
- `sort`: Sort order, either `newest` or `oldest`.

## Sample JSON Payloads

### Create Note (`POST /api/notes`)
**Request Body:**
```json
{
  "title": "Build Full Stack Portfolio",
  "content": "Deploy portfolio, to-do app, and REST API to GitHub."
}
```

**Response (`201 Created`):**
```json
{
  "message": "Note created successfully.",
  "data": {
    "id": "b1f2c3d4-...",
    "title": "Build Full Stack Portfolio",
    "content": "Deploy portfolio, to-do app, and REST API to GitHub.",
    "createdAt": "2026-12-04T04:40:00.000Z",
    "updatedAt": "2026-12-04T04:40:00.000Z"
  }
}
```

### Update Note (`PUT /api/notes/:id`)
**Request Body:**
```json
{
  "title": "Build Full Stack Portfolio (Done)",
  "content": "All three CodeOrbit Tech internship tasks completed."
}
```

### Error Response Example (`404 Not Found`)
```json
{
  "error": "Not Found",
  "message": "No note found with id 'unknown-id'."
}
```

## Testing with Postman

1. Open **Postman** and click **Import**.
2. Select `postman_collection.json` from this folder.
3. Run the requests in order (`1. Get All Notes` -> `2. Create Note` -> `3. Get Single Note` -> `4. Update Note` -> `5. Delete Note` -> `6. Get Non-Existent Note`). Request #2 automatically saves the created note ID to `{{createdNoteId}}` for the subsequent requests.

## Automated Tests

Run the following command to execute the automated tests:

```bash
npm test
```

Tests use Supertest and an isolated temporary SQLite database. They cover health, Swagger, CRUD, search, pagination, validation, malformed JSON, and 404 responses.
