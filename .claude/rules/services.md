---
paths:
  - "src/services/**"
  - "src/core/error.response.js"
  - "src/helpers/**"
  - "src/utils/**"
---

# Services

## Shape

- A class with `static async` methods, exported as the class. `notification`, `apiKey` and `upload` export plain functions instead; in those files, match the file.
- **One object as the parameter, with named fields**: `addToCart({ userId, productId, quantity })`. A method that can run inside the transaction of another service also takes `session`, as `checkoutReview` and `applyDiscount` do.
- Helpers of one file are plain functions above the class and are not exported: `priceCart`, `readDiscounts`, `startSession`.
- Never `req` or `res`. Lint refuses `express` in a service.

## Input

- **Every value from a request goes through `src/utils/validate.js` before it reaches a query**: `toObjectId`, `toText`, `toCode`, `toQuantity`, `toPaging`. Without this a body such as `{ "email": { "$ne": null } }` runs as a query operator.
- Check at the top of the method, before the first query and before a transaction opens. `orderByUser` reads the address before `withTransaction`.
- Pass the name of the field, `toObjectId(productId, 'productId')`, so the client reads which value was wrong.
- A new kind of value gets its own `toX`: in the service while one file needs it, as `toEmail` in `access.service.js`, in `validate.js` from the second.
- **Take named fields out of a body.** Never hand a whole body to `create` or to an update, or a client sets `isPublish` or `discount_use_count` for itself. The `Product` constructor and `createDiscountCode` both pick their fields.
- What gets stored is checked once more by the schema: `required`, `min`, `enum`. A rule the schema cannot say (the start is before the end, a percentage is at most 100) is checked in the service.
- **Prices and names are read from the database.** A client sends ids and quantities only.
- Money is rounded with `roundMoney` after every sum.

## Refusing

Throw an error from `src/core/error.response.js`. Its status is the answer.

| Error | Status | When |
|---|---|---|
| `BadRequestError` | 400 | A value is wrong, or a rule says no: empty cart, no stock, expired code |
| `AuthFailureError` | 401 | No token, a bad token, wrong email or password |
| `ForbiddenError` | 403 | The caller is known and can see the thing, but may not change it. Also the API key and a refresh token that was used before |
| `NotFoundError` | 404 | It is not there, or it belongs to somebody else |
| `ConflictRequestError` | 409 | It already exists |

- **"Not there" and "not yours" give the same 404.** Ownership is in the filter (`mongodb.md`), so the service cannot tell them apart and the client cannot probe for ids.
- A message is one plain sentence a client can show. It says what is wrong and, where there is a way out, what to do: `'Product … is no longer sold. Remove it from the cart'`.
- Never say more than the caller may know. Login answers `'Wrong email or password'` for both cases.
- **Do not catch an error to translate it.** `toErrorResponse` in `src/helpers/errorHandler.js` already turns token errors into 401, cast and validation errors into 400, and a duplicate key into 409. An error from a new library that is the client's fault gets a case there.
- Everything it does not recognise becomes a 500 with a generic message, and is logged. That is what keeps internals out of answers, so do not put `err.message` of an unknown error into one.
- A check for "does it exist already" in JavaScript is only there for a better message. The unique index is the guard.

## Guarantees

- The service opens the transaction with `withTransaction(async session => …)` and passes `session` to every repository call inside. The rules for what happens in it are in `mongodb.md`.
- When a repository reports that a conditional write did not happen (`reserveStock` returned `false`), throw inside the transaction, so everything before it is undone.
- **What reaches outside happens after the commit.** A notice is sent as `pushNotiToSystem({ … }).catch(console.error)`, not awaited: a notice that fails must not fail an order that is already stored. Cloudinary and S3 are never called inside a transaction.

## One service calling another

- For a rule another resource owns, call its service instead of copying the rule: checkout asks `DiscountService.applyDiscount`.
- For a plain read of another resource, use its repository: the cart reads `findProductsOnSale`.
- Two services that need each other share a part that belongs lower. Move it into a repository or a helper.

## Lists that are extended

- **A product type** is a class that extends `Product` with its `attributeModel`, one `registerProductType` line, its attribute schema, and its name in the `enum` of `product_type` in `product.model.js`. Add it to the loop of `'creates every type together with its stock'`.
- **A notification type** is its code in `enumType` of `notification.model.js` and its text in `CONTENT` of `notification.service.js`.
