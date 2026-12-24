---
paths:
  - "src/routes/**"
  - "src/controllers/**"
  - "src/core/**"
  - "src/app.js"
---

# Routes and controllers

## Routes

- One folder per resource in `src/routes/`, registered in `src/routes/index.js` under `/v1/api/<resource>`. The API key and the permission check are applied there, once, for everything.
- **Every handler is wrapped**: `router.post('/order', asyncHandle(controller.orderByUser))`. Without it a rejected promise never reaches the error handler and the request hangs. Lint refuses a bare handler.
- **Public routes stand above `router.use(authentication)`, private ones below it.** In a file that is mostly public, the one private route takes the middleware itself, as `/shop/logout` does.
- `authenticationRefresh` belongs to `/shop/handlerefreshtoken` and to no other route. It accepts a refresh token, and a refresh token must open nothing else.
- On an upload route the login comes first and multer second, so nobody without a login makes the server read a file.
- A route file holds no logic. The health check in `src/routes/index.js` is the only inline handler.
- **A path that exists is what clients call.** Renaming it, or changing its method, is a behaviour change: ask.
- A new route lets the method say the action: `POST ''`, `GET ''`, `GET '/:orderId'`, `DELETE ''`, as checkout and discount do. No new `/create`, `/get-list` or `/update` paths.

## Controllers

- A class with arrow-function methods, exported as one instance. Arrow functions, because the route passes the method on its own, without the object.
- **One method is one call to a service**, wrapped in `new Success({ message, metadata }).send(res)`. `Created` when the request stored something new, `Success` for everything else.
- **The caller's id comes from `req.user.userID`**, never from the body or the query string. Spread the request first and the id last, so the request cannot overwrite it: `{ ...req.body, userId: req.user.userID }`.
- What the middleware leaves on the request: `req.user`, `req.keyStore`, `req.refreshToken`, `req.file`. A controller reads those, `req.params`, `req.query` and `req.body`, and nothing else.
- A controller may pick fields out of the request, check that an upload has a file, and leave an internal field out of the answer, as `checkoutReview` drops `discountId`.
- A controller does not check values, decide anything, query, or catch errors. Checks live in the service, so they also hold when another service calls it.

## Answers

```
success   { "message": "Order Success", "status": 201, "metadata": { ... } }
error     { "status": "error", "code": 400, "message": "The cart is empty" }
```

- A list is an array in `metadata`. A paged list reads `limit` and `page` from the query string.
- **Errors are sent in one place**, the last handler of `src/app.js`. Nothing else calls `res.status()` for an error: a service throws, `asyncHandle` passes it on, `toErrorResponse` chooses the status and the words.
- The two shapes, the status of a refusal and the fields of `metadata` are what clients are built on. Changing one is a behaviour change: ask.

## Docs

A new or changed route, header or response shape is also a change to the API table in `README.md`.
