# Inventory

The stock of a small shop and the people who work with it.

## Language

### People

**Worker**:
A person who works with the shop's stock and signs in under a unique username. Every worker has exactly one role.
_Avoid_: User, employee, account

**Role**:
What a worker is allowed to do: either admin or storekeeper.
_Avoid_: Permission, group

**Admin**:
The role of a worker who may do everything, including adding other workers and managing products.
_Avoid_: Administrator, manager, owner

**Storekeeper**:
The role of a worker who may view products, stock and movements and record receipts and write-offs, but may not manage products or add other workers.
_Avoid_: Clerk, staff

### Stock

**Product**:
A kind of goods the shop keeps, described by a name, an SKU and a unit.
_Avoid_: Item, good, article

**SKU**:
The shop's code for a product. Every product has one, and it is unique regardless of letter case.
_Avoid_: Article number, product code

**Unit**:
What a product's quantity is counted in: pieces (pcs), grams (g) or millilitres (ml). It is fixed once the product has movements.
_Avoid_: Measure, UOM

**Quantity**:
How much of a product a movement adds or removes: a whole number of units greater than zero.
_Avoid_: Amount, count

**Stock**:
How much of a product the shop has now: all its receipts minus all its write-offs. It is never negative.
_Avoid_: Balance, inventory, remainder

**Movement**:
A permanent record of a change in one product's stock, made by one worker. It is either a receipt or a write-off.
_Avoid_: Transaction, operation, entry

**Receipt**:
A movement that adds to a product's stock.
_Avoid_: Delivery, purchase, income

**Write-off**:
A movement that removes from a product's stock, whatever the reason.
_Avoid_: Issue, expense, withdrawal

**Reversal**:
A receipt or write-off that corrects a mistaken movement: it refers to that movement, has the opposite direction and the same quantity, and always has a comment. Every movement, including a reversal, can be reversed only once.
_Avoid_: Cancellation, edit, undo

**Minimum stock**:
An optional threshold of a product, below which the product needs reordering.
_Avoid_: Reorder point, safety stock

**Needs reordering**:
Said of a product whose stock is lower than its minimum stock. A product with no minimum stock never needs reordering.
_Avoid_: Low stock, out of stock
