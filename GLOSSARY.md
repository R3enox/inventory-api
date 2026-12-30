# Inventory

The stock of a small shop and the people who work with it.

## Language

**Worker**:
A person who works with the shop's stock and signs in under a unique username. Every worker has exactly one role.
_Avoid_: User, employee, account

**Role**:
What a worker is allowed to do: either admin or storekeeper.
_Avoid_: Permission, group

**Admin**:
The role of a worker who may add other workers.
_Avoid_: Administrator, manager, owner

**Storekeeper**:
The role of a worker who may not add other workers.
_Avoid_: Clerk, staff
