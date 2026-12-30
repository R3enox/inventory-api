# 02: Record movements and view history

**What to build:** Every worker records receipts and write-offs of a product. The product's stock changes accordingly, and its history shows every movement and who recorded it. Nobody can write off more than there is in stock. Details are in the [spec](../spec.md) and [ADR-0003](../../../docs/adr/0003-immutable-movements.md).

**Blocked by:** 01 (Add and view products)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `POST /products/:id/movements` with `{ "type": "receipt", "quantity": 10, "comment": "Delivery" }` returns `201` with `{ "id", "productId", "type": "receipt", "quantity": 10, "comment": "Delivery", "worker": { "id", "username" }, "createdAt" }`. `createdAt` is an ISO 8601 string in UTC.
- [ ] The same request without `comment`, or with `null`, returns `201` with `"comment": null`.
- [ ] The two requests above work both as an admin and as a storekeeper. `worker` is the signed-in worker, even if the body names another one.
- [ ] After a receipt of 10 and a write-off of 4 (`{ "type": "write_off", "quantity": 4 }`, `201`), `GET /products` and `GET /products/:id` return `200` with `"stock": 6` for the product. The stock of other products does not change.
- [ ] A write-off of exactly the current stock returns `201`, and `GET /products/:id` then returns `"stock": 0`.
- [ ] A write-off of more than the current stock returns `409` with code `INSUFFICIENT_STOCK`. `GET /products/:id` and `GET /products/:id/movements` then return the same data as before.
- [ ] For a product with `"minimumStock": 5`, `GET /products/:id` returns `"needsReordering": true` with stock 4, and `false` with stock 5 and 6.
- [ ] `POST /products/:id/movements` returns `400` with code `VALIDATION_ERROR` when:
  - `type` is missing or is neither `receipt` nor `write_off`;
  - `quantity` is missing or not a whole number from 1 to 1,000,000,000, for example `0`, `-1`, `1.5` or `"5"`;
  - `comment` is not `null` or a string of 1 to 500 characters after trimming.
- [ ] `GET /products/:id/movements` as an admin and as a storekeeper returns `200` with an array of all movements of this product only, from newest to oldest. Movements with the same time go by `id`, highest first. Without movements it returns `[]`.
- [ ] `POST` and `GET /products/:id/movements` with an unknown id, or with an id that is not a positive integer, return `404` with code `NOT_FOUND`.
- [ ] Each of these requests without a session returns `401` with code `UNAUTHENTICATED`.

Other checks:

- [ ] Code review confirms that the stock check and the insert run in one transaction. The tests cannot prove it.
- [ ] Stock is computed from movements and is not stored in the database.
- [ ] The README describes these requests and who may use them, and its opening paragraph names stock keeping.
