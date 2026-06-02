---
name: clean-code-patterns
description: "Best practices for writing clean, maintainable, readable, and beautifully structured code following DRY, SOLID, and clear naming conventions."
---

# Clean Code Patterns - Software Craftsmanship

Guidelines to ensure our code is self-documenting, elegant, and modular.

## Naming Conventions
- **Variables & Functions**: Descriptive, action-oriented camelCase for JS/TS, snake_case for Python. Avoid single-letter variables unless they are loop indexes.
- **Boolean States**: Prefix with verbs like `is`, `has`, `should` (e.g., `isLocked`, `hasRecipe`).

## Cognitive Complexity & Functions
- **Single Responsibility**: Every function should do exactly one thing.
- **Short Functions**: Prefer keeping functions under 30 lines.
- **Early Return**: Avoid deep nested `if-else` blocks. Return early when conditions are not met.
- **No Hardcoded Values**: Use constant tokens or enums for magic strings/numbers.
