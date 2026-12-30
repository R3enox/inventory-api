# Stock keeping

Status: ready-for-agent

## Problem Statement

The API knows the shop's workers but not its goods. Workers cannot see how much of each product the shop has, what needs reordering, or who recorded a change in stock.

## Solution

Admins manage products. All workers record receipts and write-offs and see the current stock of every product and the full history of each product's movements. Stock is never negative.

**Movements are never changed or deleted. A mistake is corrected with a reversal, and both stay in the history.**

## User Stories

1. As an admin, I want to add a product with a name, an SKU and a unit, so that the shop can track its stock.
2. As an admin, I want to set an optional minimum stock, so that the product is marked when it needs reordering.
3. As an admin, I want to change a product's name, SKU and minimum stock, so that its description stays correct.
4. As an admin, I want to remove a product's minimum stock, so that it is no longer marked for reordering.
5. As an admin, I want to change the unit of a product without movements, so that I can fix a mistake made when adding it.
6. As an admin, I want a clear refusal when I change the unit of a product with movements, so that its history keeps its meaning.
7. As an admin, I want a clear error when an SKU is taken, in any letter case, so that two products never share one.
8. As an admin, I want to delete a product without movements, so that a product added by mistake does not stay in the list.
9. As an admin, I want a clear refusal when I delete a product with movements, so that its history is not lost.
10. As a worker, I want to see all products with their current stock, so that I know what the shop has.
11. As a worker, I want to see one product with its current stock, so that I can check it quickly.
12. As a worker, I want products below their minimum stock to be marked, so that I know what needs reordering.
13. As a worker, I want to record a receipt, so that stock grows when goods arrive.
14. As a worker, I want to record a write-off, so that stock drops when goods leave.
15. As a worker, I want a clear refusal when I write off more than there is in stock, so that stock is never negative.
16. As a worker, I want to add a comment to a movement, so that others understand the reason.
17. As a worker, I want to see all movements of a product from newest to oldest, so that I can understand its current stock.
18. As a worker, I want to see who recorded each movement, so that I know whom to ask.
19. As a worker, I want to reverse a mistaken movement with a comment, so that stock is correct again and the reason is known.
20. As a worker, I want a reversal to refer to the movement it corrects, so that I can tell it from an ordinary movement.
21. As a worker, I want to reverse a mistaken reversal, so that I can correct that mistake in the same way.
22. As a worker, I want a clear refusal when a movement has already been reversed, so that a correction is not applied twice.
23. As a worker, I want a clear refusal when a reversal would make stock negative, so that I know other movements must be corrected first.
24. As a worker, I want a clear error when the input is invalid, so that I can correct it.
25. As a storekeeper, I want a clear refusal when I try to add, change or delete a product, so that I know that my role does not allow it.
26. As the shop owner, I want no one to see or change stock without signing in, so that the data stays inside the shop.

## Implementation Decisions

### Access

- All routes below come after the existing authentication check.
- An admin may do everything. A storekeeper may view products, stock and movements and record receipts, write-offs and reversals.
- The authentication check now also passes on the worker's id, not only the role, so that a movement can store its author. The author never comes from the request body.

### Schema

- `products`: integer `id` (primary key), `name`, unique `sku`, `unit` (`pcs`, `g` or `ml`), nullable integer `minimum_stock`.
- `movements`: integer `id` (primary key), `product_id` (foreign key, indexed), `type` (`receipt` or `write_off`), integer `quantity`, nullable `comment`, nullable unique `reverses_id` (foreign key to `movements`), `worker_id` (foreign key), `created_at`.
- The foreign keys of `movements` do not cascade.
- Stock is not stored. It is always computed as the sum of receipts minus the sum of write-offs, and is `0` without movements.

### Stock and movements

- See ADR-0003 for why movements are immutable.
- The stock check and the insert of the movement run in one transaction. The same applies to a reversal.
- A write-off may bring stock to exactly `0`.
- A reversal takes its product and quantity from the original movement and has the opposite type.
- Every movement, including a reversal, can be reversed only once.
- A reversal of a receipt is a write-off, so it obeys the same stock check.
- The check for movements and the change of the unit or the deletion of the product also run in one transaction.
- A product needs reordering when its stock is lower than its minimum stock. Equal is not lower. Without a minimum stock it never needs reordering.

### API contract

| Request                        | Access      | Success                 | Errors                                                                                                              |
| ------------------------------ | ----------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /products`                | all workers | `200` with `Product[]`  | `401 UNAUTHENTICATED`                                                                                               |
| `GET /products/:id`            | all workers | `200` with `Product`    | `401 UNAUTHENTICATED`, `404 NOT_FOUND`                                                                              |
| `POST /products`               | admin       | `201` with `Product`    | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `409 SKU_TAKEN`                                     |
| `PATCH /products/:id`          | admin       | `200` with `Product`    | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 SKU_TAKEN`, `409 UNIT_LOCKED` |
| `DELETE /products/:id`         | admin       | `204`                   | `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 PRODUCT_HAS_MOVEMENTS`                                |
| `GET /products/:id/movements`  | all workers | `200` with `Movement[]` | `401 UNAUTHENTICATED`, `404 NOT_FOUND`                                                                              |
| `POST /products/:id/movements` | all workers | `201` with `Movement`   | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`, `409 INSUFFICIENT_STOCK`                            |
| `POST /movements/:id/reversal` | all workers | `201` with `Movement`   | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`, `409 ALREADY_REVERSED`, `409 INSUFFICIENT_STOCK`    |

- `Product` is `{ id, name, sku, unit, minimumStock, stock, needsReordering }`. `minimumStock` may be `null`.
- `Movement` is `{ id, productId, type, quantity, comment, reversesId, worker: { id, username }, createdAt }`. `comment` and `reversesId` may be `null`. `createdAt` is an ISO 8601 string in UTC.
- Adding a product takes `name`, `sku`, `unit` and an optional `minimumStock`.
- Changing a product takes any of these fields, at least one. `minimumStock: null` removes the minimum stock. Sending the current unit is allowed even if the product has movements.
- Recording a movement takes `type`, `quantity` and an optional `comment`.
- Reversing a movement takes only a required `comment`.
- Products are sorted by SKU. Movements go from newest to oldest; movements with the same time go by `id`, highest first. Neither list has pagination.
- Checks run in this order: `401`, `403`, `400`, `404`, `409`. When a movement is already reversed and the stock is also too low, the answer is `ALREADY_REVERSED`.
- An id in the address that is not a positive integer gives `404 NOT_FOUND`.
- Errors keep the existing format `{ error: { code, message } }`.

### Validation

- `name` has 1 to 200 characters and `comment` has 1 to 500. Spaces around them are removed before the check.
- `sku` has 1 to 64 characters: Latin letters, digits, `.`, `_`, `-` and `/`. It is stored in uppercase, so letter case does not matter.
- `quantity` and `minimumStock` are whole numbers from 1 to 1,000,000,000. A string with a number is invalid.
- Request bodies are validated by the project's own code, without a new dependency.

### Documentation

- The README describes the new requests and who may use them, and its opening paragraph names stock keeping.

## Testing Decisions

- Tests check external behavior: HTTP responses and what later requests return. They do not check internal calls or read the database directly.
- There is one seam, the existing one: HTTP requests to the application with an in-memory database, as in the worker tests.
- Time is controlled with a fake clock, as in the session tests. It is needed for `createdAt` and for the order of movements, including movements with the same time.
- The tests cover:
  - every request in the contract for both roles and without a session;
  - every error code in the contract, and the order of checks;
  - validation limits on both sides;
  - stock after receipts, write-offs and reversals, including a write-off to exactly `0`;
  - that a refused movement changes neither the stock nor the history;
  - reordering below, at and above the minimum stock;
  - reversal of a receipt, of a write-off and of a reversal, and a second reversal of each;
  - that the author is the signed-in worker even if the body names another one.
- The tests cannot prove that the stock check and the insert share a transaction: the database driver is synchronous, so parallel requests pass without one. Code review must check it.

## Out of Scope

- Several warehouses or storage locations.
- Prices, suppliers, batches and expiry dates.
- Fractional quantities and conversion between units.
- Pagination, search and filters.
- Archiving or hiding a product with movements.
- Stock on a past date and reports.
- Notifications about products that need reordering.
- Changing or deleting movements.
- A user interface.

## Further Notes

- Without pagination, the responses grow with the number of products and movements.
- A product with movements stays in the list forever, even if the shop no longer sells it.
