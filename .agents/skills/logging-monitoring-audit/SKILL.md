---
name: logging-monitoring-audit
description: "Structured logging, centralized exception handling, application monitoring, and security audit log patterns."
---

# Logging, Monitoring & Audit - Observability Standards

Guidelines for logging exceptions, auditing operations, and monitoring live applications.

## Structured Logging
- Use structured JSON logging in production (log level, timestamp, execution context, user id).

## Centralized Exception Handling
- Enforce custom middlewares/handlers to catch all unhandled exceptions, log them with stack traces internally, and return standard, non-leak HTTP 500 error responses to the client.

## Audit Logs (Crucial for Restaurants)
- Write an immutable record whenever critical actions take place:
  - Cash drawer opened / closed.
  - Price changes / Recipe deletions.
  - Order cancelation or manual discounts.
