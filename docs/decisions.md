# Decisions

What is settled. Read this before planning a change. **Do not open one again without a new fact**, such as the one in the last column; a review that would like it otherwise is not a new fact.

One row per decision, true today. When a decision changes, rewrite its row; git keeps the old one. When its subject is gone, delete it. Questions that still wait for an answer are in the Decisions table of `docs/optimization/queue.md`, and so are the measurements, under the id in the second column.

| Decision | From | Why | Not chosen | A new fact would be |
|---|---|---|---|---|
| `Inventories` decides what can be sold. The quantity on a product is a copy, written after the order is committed | D1, P2-4 | The transaction of an order has one write less for every product in it | Writing both in the transaction | A client needs the shown quantity to be exact |
| A use of a discount code is a document in `DiscountUsages`, and the code keeps a counter | P2-1 | With 50,000 uses in an array, 20 buyers at once finished no order in most rounds | An array on the code | |
| The inventory stores no reservations | P2-2 | Nothing read them, and they slowed down every order. The order says what was bought | An array on the inventory | Stock has to be held before an order is placed |
| The public product list and the search answer with seven fields | D5, P1-6 | Whole documents made the list about half as fast | Whole documents | A client needs one more field in a list |
| An API key is kept in the process for 60 seconds, so a revoked key works that much longer | P1-5 | It was a query on every request | A query per request | A key must stop at once |
| Notifications are removed after 90 days | D3, P2-6 | The collection grew forever | Keeping them | |
| Drafts are found with `isPublish: false`. `isDraft` has no index | P1-3 | The two flags are always set together, and one index serves both lists | A second index | The flags are no longer opposites |
| A comment stores its path, `comment_path`, and the answers no longer have `comment_left` and `comment_right` | D6, P2-7 | A reply to an early thread renumbered every later comment of the product: 934 ms on 10,000 comments, now 8 ms | A left and a right number (nested set) | |
| The settings of the live server are in `~/shopgoldz.env`, and every deploy copies them to `.env` | D7, P3-1 | The checkout of a deploy removes a `.env` inside its folder | A `.env` in the checkout | |
| The server still asks for its indexes when it starts, also in production | P3-5 | It takes 10 ms when they are there, and the unique ones guard carts, stock and discount codes | `autoIndex` off in production | |
| Redis, RabbitMQ and Kafka are not part of the API | P4 | Production would need them to run, and no number asks for them yet | | A measurement shows the need |
