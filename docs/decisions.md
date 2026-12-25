# Decisions

What is settled. Read this before planning a change. **Do not open one again without a new fact**, such as the one in the last column; a review that would like it otherwise is not a new fact.

One row per decision, true today. When a decision changes, rewrite its row; git keeps the old one. When its subject is gone, delete it. Questions that still wait for an answer are in the Decisions table of `docs/optimization/queue.md`, and so are the measurements, under the id in the second column.

| Decision | From | Why | Not chosen | A new fact would be |
|---|---|---|---|---|
| `Inventories` decides what can be sold. The quantity on a product is a copy, written after the order is committed | D1, P2-4 | The transaction of an order no longer writes the product, which comments write too | Writing both in the transaction | A client needs the shown quantity to be exact |
| A use of a discount code is a document in `DiscountUsages`, and the code keeps a counter | P2-1 | With 50,000 uses in an array, 20 buyers at once finished no order in most rounds | An array on the code | |
| The inventory stores no reservations | P2-2 | Nothing read them, and they slowed down every order. The order says what was bought | An array on the inventory | Stock has to be held before an order is placed |
| The public product list and the search answer with seven fields | D5, P1-6 | Whole documents made the list about half as fast | Whole documents | A client needs one more field in a list |
| An API key is kept in the process for 60 seconds, so a revoked key works that much longer | P1-5 | It was a query on every request | A query per request | A key must stop at once |
| Notifications are removed after 90 days | D3, P2-6 | The collection grew forever | Keeping them | |
| Drafts are found with `isPublish: false`. `isDraft` has no index | P1-3 | The two flags are always set together, and one index serves both lists | A second index | The flags are no longer opposites |
| Comments keep both indexes, although a reply early in a long thread got slower | P1-2 | Every read of a thread got faster | No indexes | P2-7 stores threads another way |
| Redis, RabbitMQ and Kafka are not part of the API | P4 | Production would need them to run, and no number asks for them yet | | A measurement shows the need |
