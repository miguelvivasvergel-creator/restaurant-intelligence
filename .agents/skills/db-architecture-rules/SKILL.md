---
name: db-architecture-rules
description: "Guidelines for robust database schema design, index optimization, transactional safety, normalization, and performant query design."
---

# DB Architecture Rules - Database Logic & Performance

Guidelines for structuring resilient databases and writing optimized queries.

## Schema Design Rules
- **Foreign Keys**: Always define explicit foreign keys to maintain referential integrity.
- **Cascades**: Use cascading deletes and updates carefully to prevent accidental data loss.
- **Normalization**: Strive for 3NF (Third Normal Form) but selectively de-normalize for read-heavy operations where performance demands it (e.g., storing pre-calculated sales totals).

## Query & Index Optimization
- **Index Strategy**: Always add indexes to foreign key columns, columns frequently used in `WHERE` clauses, and fields in `JOIN` conditions.
- **Transactions**: Keep transactions short to avoid lock contention. Use appropriate isolation levels.
- **N+1 Avoidance**: Use eager loading (`JOIN`s) instead of looping queries.
