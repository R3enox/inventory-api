# 04: Reverse movements

**What to build:** Every worker corrects a mistaken movement with a reversal: an opposite movement of the same quantity that refers to the mistaken one and has a comment. Both stay in the history. Every movement, including a reversal, can be reversed only once. Details are in the [spec](../spec.md) and [ADR-0003](../../../docs/adr/0003-immutable-movements.md).

**Blocked by:** 02 (Record movements and view history)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `POST /movements/:id/reversal` with `{ "comment": "Wrong quantity" }` for a receipt of 10 returns `201` with `{ "id", "productId", "type": "write_off", "quantity": 10, "comment": "Wrong quantity", "reversesId": <id of the receipt>, "worker": { "id", "username" }, "createdAt" }`.
- [ ] The same request for a write-off returns `201` with `"type": "receipt"` and the quantity of the write-off.
- [ ] The two requests above work both as an admin and as a storekeeper. `worker` is the worker who made the reversal, not the author of the original movement.
- [ ] After a reversal, `GET /products/:id` returns `200` with the same stock as if the original movement had never been recorded.
- [ ] `GET /products/:id/movements` returns `200` with both the original movement, unchanged, and the reversal. `reversesId` is `null` for ordinary movements, here and in the response of `POST /products/:id/movements`.
- [ ] `POST /movements/:id/reversal` for a reversal returns `201` with the type and quantity of the original movement and `"reversesId": <id of the reversal>`.
- [ ] A second `POST /movements/:id/reversal` for the same receipt, write-off or reversal returns `409` with code `ALREADY_REVERSED`, also when the stock is too low. The stock and the history do not change.
- [ ] After a receipt of 10 and a write-off of 8, reversing the receipt returns `409` with code `INSUFFICIENT_STOCK`, and the stock and the history do not change. After the write-off is reversed (`201`), reversing the receipt returns `201`, and `GET /products/:id` returns `"stock": 0`.
- [ ] `POST /movements/:id/reversal` returns `400` with code `VALIDATION_ERROR` when `comment` is missing, `null`, not a string, or not 1 to 500 characters after trimming.
- [ ] `POST /movements/:id/reversal` with an unknown id, or with an id that is not a positive integer, returns `404` with code `NOT_FOUND`.
- [ ] `POST /movements/:id/reversal` without a session returns `401` with code `UNAUTHENTICATED`.

Other checks:

- [ ] Movements recorded before this change stay in the database, with `reversesId` equal to `null`.
- [ ] Code review confirms that the checks and the insert run in one transaction. The tests cannot prove it.
- [ ] The README describes this request and who may use it.
