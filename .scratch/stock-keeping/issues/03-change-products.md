# 03: Change and delete products

**What to build:** An admin corrects a product's data and deletes a product added by mistake. A product with movements keeps its unit and cannot be deleted. A storekeeper can do neither. Details are in the [spec](../spec.md).

**Blocked by:** 02 (Record movements and view history)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `PATCH /products/:id` as an admin with any of `name`, `sku`, `unit` and `minimumStock` returns `200` with the whole changed product. Fields that were not sent stay the same, and `GET /products/:id` returns the same product.
- [ ] `PATCH /products/:id` with `{ "minimumStock": null }` returns `200` with `"minimumStock": null` and `"needsReordering": false`.
- [ ] `PATCH /products/:id` with another `unit` returns `200` for a product without movements, and `409` with code `UNIT_LOCKED` for a product with movements. After the `409` nothing is changed, even if other fields were sent too.
- [ ] `PATCH /products/:id` with the current `unit` returns `200` even for a product with movements.
- [ ] `PATCH /products/:id` with the SKU of another product, in any letter case, returns `409` with code `SKU_TAKEN`, and the product is not changed. With the product's own SKU it returns `200`.
- [ ] `PATCH /products/:id` returns `400` with code `VALIDATION_ERROR` when the body has none of the four fields, or when a sent field breaks the rules for adding a product.
- [ ] `DELETE /products/:id` as an admin returns `204` for a product without movements. `GET /products/:id` then returns `404`, and `GET /products` no longer contains the product.
- [ ] `DELETE /products/:id` for a product with movements returns `409` with code `PRODUCT_HAS_MOVEMENTS`. `GET /products/:id` then still returns `200`, and the history is the same.
- [ ] `PATCH` and `DELETE /products/:id` with an unknown id, or with an id that is not a positive integer, return `404` with code `NOT_FOUND`.
- [ ] `PATCH` and `DELETE /products/:id` as a storekeeper return `403` with code `FORBIDDEN`, and the product is not changed.
- [ ] `PATCH` and `DELETE /products/:id` without a session return `401` with code `UNAUTHENTICATED`.

Other checks:

- [ ] Code review confirms that the check for movements and the change or deletion run in one transaction. The tests cannot prove it.
- [ ] The README describes these requests and who may use them.
