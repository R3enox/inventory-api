# 01: Add and view products

**What to build:** An admin adds a product with a name, an SKU, a unit and an optional minimum stock. Every worker sees all products and any single product, with its stock and whether it needs reordering. There are no movements yet, so stock is always `0`. Details are in the [spec](../spec.md).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

Requests and expected responses:

- [ ] `POST /products` as an admin with `{ "name": "Green tea", "sku": "tea-01", "unit": "g", "minimumStock": 500 }` returns `201` with `{ "id", "name": "Green tea", "sku": "TEA-01", "unit": "g", "minimumStock": 500, "stock": 0, "needsReordering": true }`.
- [ ] The same request without `minimumStock`, or with `null`, returns `201` with `"minimumStock": null` and `"needsReordering": false`.
- [ ] `POST /products` with the unit `pcs`, `g` or `ml` returns `201` with that unit.
- [ ] `POST /products` with spaces around `name` returns `201` with the name without them.
- [ ] `POST /products` with an SKU that is taken, in any letter case, returns `409` with code `SKU_TAKEN`, and the product is not added.
- [ ] `POST /products` returns `400` with code `VALIDATION_ERROR` when:
  - `name`, `sku` or `unit` is missing or not a string;
  - `name` is not 1 to 200 characters after trimming;
  - `sku` is not 1 to 64 allowed characters (Latin letters, digits, `.`, `_`, `-`, `/`);
  - `unit` is not `pcs`, `g` or `ml`;
  - `minimumStock` is not `null` or a whole number from 1 to 1,000,000,000, for example `0`, `1.5` or `"5"`.
- [ ] `POST /products` as a storekeeper returns `403` with code `FORBIDDEN`, even with an invalid body, and the product is not added.
- [ ] `GET /products` as an admin and as a storekeeper returns `200` with an array of all products, sorted by SKU. Without products it returns `[]`.
- [ ] `GET /products/:id` as an admin and as a storekeeper returns `200` with the same product as in the list.
- [ ] `GET /products/:id` with an unknown id, or with an id that is not a positive integer, returns `404` with code `NOT_FOUND`.
- [ ] Each of these requests without a session returns `401` with code `UNAUTHENTICATED`.

Other checks:

- [ ] The README describes these requests and who may use them, and its opening paragraph names products.
