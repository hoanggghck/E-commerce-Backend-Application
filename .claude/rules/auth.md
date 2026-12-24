---
paths:
  - "src/auth/**"
  - "src/routes/index.js"
  - "src/routes/access/**"
  - "src/controllers/access.controller.js"
  - "src/services/access.service.js"
  - "src/services/keyToken.service.js"
  - "src/services/apiKey.service.js"
  - "src/models/keyToken.model.js"
  - "src/models/apiKey.model.js"
  - "src/models/shop.model.js"
  - "src/utils/token.js"
---

# API key, login and tokens

## The path every request takes

| Step | Reads | Refuses with | Leaves on the request |
|---|---|---|---|
| `apiKey` | `x-api-key` | 403 | `req.objKey` |
| `permision('0000')` | `req.objKey.permissions` | 403 | |
| `authentication`, private routes only | `x-client-id`, `authorization` (with or without `Bearer `) | 401 | `req.user` as `{ userID, email }`, `req.keyStore` |

A private request costs two queries before its handler runs: the API key and the key store. **A query added to this path is paid by every route.** Measure before adding one.

## Tokens

- Every login makes two fresh random secrets and stores them in the key store of the account. The access token (2 days) is signed with `publicKey`, the refresh token (7 days) with `privateKey`. Whatever the names say, both are secrets and never leave the server.
- A token only counts for the account named in `x-client-id` (`checkOwner`).
- **The access token opens the private routes. The refresh token opens one route**, `/shop/handlerefreshtoken`, through `authenticationRefresh`.
- **A refresh token works once.** `rotateRefreshToken` swaps it in one conditional update. When a used one comes back, somebody copied it: the key store is removed and the account has to log in again. This is frozen (hard rule 3).
- A new login replaces the secrets, which ends every earlier session of the account. Logout removes the key store.
- The payload is `{ userID, email }`. That spelling is inside every token that was issued, and every controller reads `req.user.userID`.

## Accounts

- **An account is a shop and a buyer at once.** There is one `Shop` model, and `order_userId`, `cart_userID` and `comment_userId` all point at it.
- An email is trimmed and put in lower case before any lookup (`toEmail`).
- A password has at least 8 characters and is stored as a bcrypt hash.
- **Nothing secret goes into an answer or a log**: no password, no hash, no key, no token other than the pair just made. The shop in an answer is picked field by field: `_id`, `name`, `email`.
- Login gives the same 401 for an unknown email and for a wrong password, so nobody can probe which emails exist.

## Which status

401 means "log in again": no token, a bad token, a token of another account. 403 means "this will not work whoever you are": the API key, the permission, a refresh token that was used before.
