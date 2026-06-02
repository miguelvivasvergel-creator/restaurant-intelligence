---
name: api-security-rbac
description: "Best practices for designing RESTful APIs, JWT validation, rate limiting, and Role-Based Access Control (RBAC)."
---

# API Security & RBAC - Safe API Architectures

Guidelines for secure authentication, authorization, and endpoint protection.

## Role-Based Access Control (RBAC)
- **Granular Enforcement**: Always enforce roles at the controller/route level (e.g. `@require_role("admin", "manager")`).
- **Data Scope Separation**: Do not rely on client-side routing to hide pages; ensure the API rejects unauthorised requests with a `403 Forbidden` response.

## Token Validation & Security
- **JWT Lifetime**: Keep Access Token TTL short (e.g. 15-30 minutes) and use secure HTTP-only cookies or short-lived headers with secure Refresh Tokens.
- **Input Sanitization**: Validate all inputs using schemas (e.g. Pydantic on Python, Zod on JavaScript) before hitting the DB layer.
