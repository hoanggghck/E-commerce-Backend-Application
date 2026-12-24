---
paths:
  - "src/config/**"
  - "src/dbs/**"
  - "server.js"
  - "scripts/**"
  - ".env.example"
  - ".github/**"
  - "src/routes/upload/**"
  - "src/controllers/upload.controller.js"
  - "src/services/upload.service.js"
---

# Configuration, outside services, scripts

## Environment

- **A new variable goes into `.env.example`** with an empty value and a line saying what needs it. No secret, key or real address is written into the repo.
- Read a variable when the value is needed, not when the file is loaded, as `getMongoConfig` does. The tests set `MONGODB_URI` after they require the app.
- A variable the server cannot run without stops the start, with a message that says what to do: `'MONGODB_URI is missing. Copy .env.example to .env and fill it in.'`
- `src/app.js` builds the app and never listens, so the tests can require it. `server.js` connects to MongoDB first, then listens, and closes both on `SIGINT` and `SIGTERM`.

## Outside services

- The clients of Cloudinary and S3 are built in `src/config/` and called from `upload.service.js` only. The tests never reach them; they check who may upload, and what.
- **What may be uploaded is decided in `multer.config.js`**: one file, 5 MB, png, jpeg, webp or gif. Changing a limit is a change clients see.
- A file name is made by the server and never taken from the client. The copy on disk is removed in a `finally`, whether the upload worked or not.
- An outside service is never called inside a transaction (`services.md`).
- RabbitMQ, Kafka, Redis and MySQL appear only in the experiments of `src/tests/`. Using one in the API makes it something production needs to run: that is the owner's decision.

## Scripts

- `scripts/` holds what the owner runs by hand against the database in `.env`, such as `create-api-key`. The agent does not run them (hard rule 2).
- A script that changes data can be run twice without harm.
- `bench/` runs on `mongodb-memory-server` only.

## Deploy

`.github/workflows/node.js.yml` runs on every push to `main`, on the live server. An edit to that file changes how production is deployed, however small it looks: ask first.
