# E-commerce backend

REST API for a marketplace: many shops sell their own products, run their own discount codes and get their own orders. Built with Node.js, Express and MongoDB.

## What is worth reading

| Topic | Where |
|---|---|
| **Checkout that cannot oversell.** Stock, discount codes, the cart and the order change in one transaction. Checking and taking stock is a single update, so two buyers never get the same last item. | [`checkout.service.js`](src/services/checkout.service.js), [`inventory.repo.js`](src/models/repositories/inventory.repo.js) |
| **Prices come from the server.** The cart holds ids and quantities. A client cannot send a price. | [`cart.service.js`](src/services/cart.service.js) |
| **Refresh tokens work once.** When a used one comes back, the whole session ends. | [`access.service.js`](src/services/access.service.js) |
| **Product types are a registry.** A new type is one small class and one line to register it. | [`product.service.js`](src/services/product.service.js) |
| **Comment threads as paths.** All replies below a comment are read with one query, and a reply changes no other comment. | [`comment.service.js`](src/services/comment.service.js), [`comment.repo.js`](src/models/repositories/comment.repo.js) |

## Run

Needs Node.js 20 or newer and a MongoDB **replica set**, because checkout uses transactions. An Atlas cluster already is one. For a local server:

```bash
mongod --replSet rs0 --dbpath ./data
mongosh --eval "rs.initiate()"     # only the first time
```

Then:

```bash
npm install
cp .env.example .env               # set MONGODB_URI
npm run create-api-key             # prints the key for the x-api-key header
npm run dev                        # http://localhost:3055
```

## Test

```bash
npm test
```

The tests send real HTTP requests to the app and use a real MongoDB in memory, so nothing has to be installed. The first run downloads MongoDB. They include eight buyers racing for three items, a double click on "order", and stolen refresh tokens.

## API

Every route starts with `/v1/api` and needs the `x-api-key` header. Private routes also need `x-client-id` (the shop id) and `authorization` (the access token). `GET /check` is an open health check.

| Route | Private | |
|---|---|---|
| `POST /shop/signup`, `/shop/login` | | Returns the shop and its tokens |
| `POST /shop/logout` | yes | |
| `POST /shop/handlerefreshtoken` | | New tokens. Send `x-client-id` and `refreshtoken` |
| `GET /product/get`, `/product/get/:id`, `/product/search/:keySearch` | | Published products only. The list and the search answer with `_id`, `product_name`, `product_thumb`, `product_price`, `product_rating`, `product_shop` and `product_slug`, the detail with the whole product |
| `POST /product/create`, `PATCH /product/update/:id` | yes | |
| `POST /product/publish/:id`, `/product/unpublish/:id` | yes | |
| `GET /product/draft/all`, `/product/publish/all` | yes | Products of the shop |
| `POST`, `GET`, `DELETE /discount` | yes | Codes of the shop |
| `GET /discount/list-product-code` | | Products a code works for |
| `POST /discount/amount` | yes | Preview of a discount |
| `POST /cart`, `POST /cart/update`, `DELETE /cart`, `GET /cart/get-list` | yes | |
| `POST /checkout/review` | yes | Totals. Changes nothing |
| `POST /checkout/order` | yes | Places the order |
| `GET /checkout/order`, `/checkout/order/:id` | yes | Order history |
| `POST`, `GET`, `DELETE /comment` | yes | |
| `GET /notification` | yes | New orders and products of the shop, of the last 90 days |
| `POST /upload`, `/upload/thumb`, `/upload/bucket` | yes | Images to Cloudinary or S3 |

Order body:

```json
{
  "address": "1 Main Street",
  "discounts": [{ "shopId": "665f...", "codeId": "TEN" }]
}
```

## Structure

```
server.js            connects to MongoDB, then starts listening
src/
  routes/            paths, and who may call them
  controllers/       read the request, send the answer
  services/          the rules
  models/            schemas
  models/repositories/   database queries
  auth/              API key and tokens
  helpers/ utils/    errors, transactions, input checks
  tests/             separate experiments with RabbitMQ, Kafka, Redis and MySQL
test/                automated tests
```

## Limits

- No payment. An order starts as `pending` and cannot be cancelled yet, and shipping is always 0.
- The experiments in `src/tests` are not connected to the API. The RabbitMQ worker that belongs to them is in [sys-messagequeue](https://github.com/hoanggghck/sys-messagequeue).
- The automated tests do not reach Cloudinary or S3. They only check who may upload, and what.
