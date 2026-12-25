---
paths:
  - "src/models/**"
  - "src/services/**"
  - "src/dbs/**"
  - "bench/**"
  - "scripts/**"
---

# MongoDB

## Models

- One file per collection. `DOCUMENT_NAME` is the singular model name, `COLLECTION_NAME` the plural collection, and the file exports `{ cart: model(DOCUMENT_NAME, cartSchema) }`.
- `shop`, `keyToken` and `apiKey` export the model itself, and the last two have the two names swapped, so their collections are called `Key` and `Apikey`. Leave them: the collection name is where the data is.
- **Fields carry the prefix of their model** (`product_`, `discount_`, `cart_`, `inven_`, `order_`, `comment_`, `noti_`). Fields inside a sub-document are plain (`productId`, `quantity`), and its schema has `{ _id: false }`.
- `timestamps: true` on every schema.
- A fixed set of values is an `enum` on the field. When a service compares against it, the model file exports the constants, as `ENUM_DISCOUNT_TYPE`.
- **Copy what must not change later.** An order keeps the name and the price of each product, so an old order stays the same when the product changes. Point with an id at everything else.
- An index stands right under its schema. When it guards a rule, a line above says which: `// One open cart per account`.

## Repositories

- Plain `async` functions, exported in one object. The name says what it means for the shop: `reserveStock`, `completeCart`, `markDiscountUsed`, `findProductsOnSale`.
- One object as the parameter. `session` is an optional field of it: `.session(session ?? null)` on a read, `{ session }` in the options of a write, and `create([doc], { session })` with the document in an array.
- **A repository gets checked values and answers with facts.** It does not read a request and does not throw an HTTP error: a document or `null`, and `true` or `false` for a conditional write. The service chooses the words and the status.
- `findOneAndUpdate` asks for `{ returnDocument: 'after' }`, and for `runValidators: true` when the update carries fields a client sent.

## Queries

- **Every query has an index that serves both its filter and its sort.** A new query in a repository comes with its index in the same change, declared on the schema. A boolean field alone is not a useful index; put it in a compound index behind the field that narrows the most.
- **A read that is not saved again uses `.lean()` and selects only what the caller uses.** Lists never return whole documents by default.
- **Lists are paged through `toPaging`**, which caps the page size at 100. `sort`, `skip` and `limit` go together: without a sort, pages come in no order.
- **Ownership goes into the filter.** Look up a shop's product with `{ _id, product_shop }`, as `findProductOfShop` does, instead of fetching it and comparing afterwards.

## Writes

- **Check and change in one update.** `reserveStock`, `markDiscountUsed`, `completeCart` and `rotateRefreshToken` all put the condition in the filter and read `modifiedCount` or the returned document. Never read, decide in JavaScript, then write: two requests will both pass the check.
- **An upsert has a unique index behind it.** Two upserts at the same moment both try to insert; the index lets one through and the other gets error 11000. Try again, as `addQuantity` does.
- **A change across documents runs in `withTransaction`.** Pass `session` to every query inside. Run them one after another, because one session cannot run queries in parallel. MongoDB may run the callback again after a conflict, so nothing with an outside effect belongs in it: notifications go after the commit.
- **Two transactions that write the same document conflict, and one of them starts over.** Before writing to a document inside a transaction, ask who else writes it. The inventory of a product that sells is written by every checkout.
- **No array that grows with use.** One entry per order, per login or per use of a code belongs in its own collection with an index, not in an array on the parent. A document is read and rewritten whole, and stops at 16 MB.

## Schema changes

- A deploy builds every declared index before it reloads the server (`npm run build-indexes`). `connectMongo` asks for them once more before the server listens, which is quick when they are there. On a large collection a new index makes the deploy take longer.
- Removing an index from a schema does not drop it in the database. Write the drop into the deploy notes of the change.
- A unique index cannot be built while duplicates exist. Write the query that finds them into the deploy notes.
- A renamed field or collection leaves the old data behind. It needs a script in `scripts/` that can be run twice without harm, and the order of script and deploy in the deploy notes.

Known gaps against these rules are listed in `docs/optimization/queue.md`. Do not fix one in passing; it is an item there.
