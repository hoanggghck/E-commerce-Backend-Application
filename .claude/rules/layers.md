---
paths:
  - "src/**"
  - "server.js"
  - "eslint.config.js"
---

# Layers

A request goes route → controller → service → repository → model. The layer of a file is in its name, and lint reads that name to check what the file may `require` (see `lint.md`).

| Layer | File | Its job | May require | Lint refuses |
|---|---|---|---|---|
| Route | `src/routes/<resource>/index.js` | Path, method, who may call | Its controller, `asyncHandle`, `src/auth/`, `src/config/multer.config.js` | A service, a repository, a model, a handler without `asyncHandle` |
| Controller | `src/controllers/<resource>.controller.js` | Read the request, send the answer | Services, `src/core/` | A repository, a model |
| Middleware | `src/auth/*.js` | API key and tokens | Services, `src/core/`, `src/helpers/` | A controller, a repository, a model |
| Service | `src/services/<resource>.service.js` | The rules of the shop | Repositories, other services, `src/core/error.response.js`, `src/helpers/`, `src/utils/`, `src/config/` | `express`, a controller, `success.response`, a model |
| Repository | `src/models/repositories/<resource>.repo.js` | Queries | Models, `src/utils/` | `express`, a controller, a service, `error.response` |
| Model | `src/models/<resource>.model.js` | Schema and indexes | Nothing from `src/` | Everything above it |

Why the direction matters: a service that never sees `req` can be called by another service or by a script, and a repository that never throws an HTTP error can be used inside any transaction.

One call goes upward today: `access.service.js` takes `createTokenPair` from `src/auth/authUtils.js`. Do not add a second.

## Services that still hold their own queries

`access`, `apiKey`, `checkout`, `comment`, `keyToken`, `notification` and `product` query a model directly, from before the repositories existed. `discount` requires its model only for the enum constants. They are listed as `SERVICES_WITH_OWN_QUERIES` in `eslint.config.js`.

- **That list only gets shorter.** A new service does not go on it.
- A new query for one of those resources goes into `src/models/repositories/<resource>.repo.js`, created if it is not there yet.
- Moving the old queries is a change of its own, with its own test run. Not in passing.

## The support folders

| Folder | Holds | Example |
|---|---|---|
| `src/core/` | The two shapes of an answer: error classes and success classes | `BadRequestError`, `Created` |
| `src/helpers/` | Functions that wrap other code | `asyncHandle`, `withTransaction`, `toErrorResponse` |
| `src/utils/` | Functions that only compute: no database, no request | `toObjectId`, `roundMoney`, `selectData` |
| `src/config/` | Reading the environment, building clients of outside services | `getMongoConfig`, `uploadDisk` |

A function used by one file stays in that file, above the class. It moves to `utils/` or `helpers/` when a second file needs it.

## Names

- **`<resource>.<layer>.js`, the resource in singular camelCase**: `keyToken.service.js`, `apiKey.model.js`. `comments.controller.js` is the one plural; do not copy it.
- A resource keeps its name through the layers: `cart.model.js`, `cart.repo.js`, `cart.service.js`, `cart.controller.js`, `routes/cart/`. Where the names differ (`access` works on `shop`, `checkout` writes `order`), the service is named after what the client does and the model after what is stored.
- **A name that is already in use stays as it is, typos included**: `permision`, `asyncHandle`, `getInforData`, `applieTo`, `meterial`, `userID`. Some of them are in request bodies, in stored documents or inside signed tokens, so a rename is a behaviour change or a migration. Ask first.
- New names are spelled correctly, and an id is `userId`, `productId`, `orderId`.

## Adding a resource

1. Model, with its indexes: `mongodb.md`.
2. Repository for its queries.
3. Service for its rules: `services.md`.
4. Controller, then the route folder, then one line in `src/routes/index.js`: `http.md`.
5. The API table in `README.md`.
6. A test file in `test/`: `testing.md`.
