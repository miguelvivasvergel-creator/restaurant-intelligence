---
name: test-automation-qa
description: "Guidelines and structures for writing unit, integration, and E2E automation tests."
---

# Test Automation & QA - Testing Standards

How to write maintainable, reliable tests for both backend and frontend layers.

## Backend Testing (FastAPI / Pytest)
- **Database Sandboxing**: Use a separate test database or transaction rollback mechanism for each test run.
- **Mocking**: Mock external API calls (e.g. email senders, payment gateways) using pytest fixtures.

## Frontend Testing (Vitest & E2E)
- **Component Tests**: Test key UI states (loading, empty, success, error) to prevent regressions.
- **E2E (Playwright/Cypress)**: Automate high-priority user paths (e.g. creating an order, adding a product).
