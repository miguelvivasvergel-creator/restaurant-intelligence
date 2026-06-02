---
name: n8n-automation-agents
description: "Workflows automation with n8n, node error handling, agentic AI frameworks, tool definitions, and multi-agent hierarchies."
---

# n8n Automation & Agentic AI - Workflows & Agent Architecture

Guidelines for building automated workflows in n8n and structuring functional AI Agents.

## n8n Workflow Automation
- **Webhook Nodes**: Use webhook triggers with standardized authentication (headers / api-keys) for secure communication between Rivelis and n8n.
- **Error Handling**: Set default "On Error" node behavior to route failures to a centralized error workflow or notify Slack/Email instead of silently failing.
- **Sub-workflows**: Break complex integrations into reusable sub-workflows using the "Execute Workflow" node to keep canvasses clean.

## Agentic AI Architecture
- **Tool Definition**: Ensure tools given to agents have precise, descriptive natural language docstrings and strict schemas for inputs.
- **Structured Output**: Enforce LLMs to reply using schema validations (e.g. JSON schema / Pydantic) to avoid parser errors in automated pipelines.
- **Memory & Context**: Keep agent memory transient or store conversation histories in lightweight key-value stores like Redis or relational databases, passing only relevant context windows.
