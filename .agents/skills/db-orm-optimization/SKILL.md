---
name: db-orm-optimization
description: "SQLAlchemy and SQL optimization, Alembic migrations, connection pooling configurations, and Redis caching layers."
---

# DB ORM & Caching Optimization - Advanced Backend Data Patterns

Guidelines for managing data layers efficiently with SQLAlchemy, Alembic, and Redis.

## SQLAlchemy Best Practices
- **Eager Loading**: Prevent N+1 query problems using `joinedload` for many-to-one or `subqueryload` for one-to-many relationships in queries.
- **Session Lifecycle**: Always scope database sessions strictly per request lifecycle (e.g., using FastAPI dependencies with `yield` to close sessions automatically).
- **Async Queries**: Strive for async database adapters when using async frameworks to prevent blocking event loops.

## Connection Pooling
- Configure pool sizing sensibly (e.g., `pool_size=10`, `max_overflow=20`, `pool_recycle=1800` to avoid stale database connections).

## Caching Strategy
- **Redis Caching**: Cache expensive, read-heavy query outputs (e.g., dashboard stats) with a short TTL (Time to Live), and invalidate caches on write.
