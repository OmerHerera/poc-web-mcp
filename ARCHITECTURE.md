# Architecture

## Overview

This diagram shows the WebMCP architecture with an LLM agent integration. The system has two main contexts:

**HOST (Browser Page):**

- **agent.js** - Receives user messages, calls an external LLM API to determine which tools to invoke, parses the LLM's tool call responses, and executes them via the WebMCP client
- **LLM API** - External service (OpenAI, Anthropic, Ollama, or custom backend) that decides which tools to call based on user intent
- **WebMCP Client** - Sends JSON-RPC requests via `postMessage` to the iframe

**WEBPAGE (iframe):**

- **Polyfill + Tools** - The `navigator.modelContext` polyfill that registers and executes tool handlers in the webpage's context

**Data Flow:**

1. User sends a message → `agent.js`
2. `agent.js` calls LLM API via `fetch`
3. LLM returns tool calls to execute
4. `agent.js` invokes `client.callTool()`
5. WebMCP Client sends `postMessage` to iframe
6. Polyfill executes tool handler and returns result

## Diagram

```
┌─────────────────────────────────────────────────────────┐
│  HOST (HTML page in browser)                            │
│                                                         │
│  ┌─────────────────┐      ┌─────────────────────────┐   │
│  │  agent.js       │─────→│  LLM API (external)     │   │
│  │                 │ fetch│  • OpenAI API           │   │
│  │  • Get user msg │←─────│  • Anthropic API        │   │
│  │  • Call LLM API │      │  • Local Ollama         │   │
│  │  • Parse tool   │      │  • Your own backend     │   │
│  │    calls        │      └─────────────────────────┘   │
│  │  • Execute via  │                                    │
│  │    client       │                                    │
│  └────────┬────────┘                                    │
│           │ client.callTool()                           │
│  ┌────────▼────────┐                                    │
│  │  WebMCP Client  │                                    │
│  └────────┬────────┘                                    │
└───────────┼─────────────────────────────────────────────┘
            │ postMessage
┌───────────▼─────────────────────────────────────────────┐
│  WEBPAGE (iframe) - Polyfill + Tools                    │
└─────────────────────────────────────────────────────────┘
```

---

## What WebMCP Provides

WebMCP is a **standardized protocol** that enables any AI agent to interact with any website's tools.

| Feature          | Without WebMCP                  | With WebMCP                                         |
| ---------------- | ------------------------------- | --------------------------------------------------- |
| **Discovery**    | Agent must know each site's API | `tools/list` returns all tools with schemas         |
| **Schema**       | No standard format              | JSON Schema for every tool (types, required fields) |
| **Invocation**   | Custom API calls per site       | Unified `tools/call` JSON-RPC for all tools         |
| **Cross-origin** | Complex CORS setup              | `postMessage` works across origins                  |
| **Security**     | No consent model                | Human-in-the-loop consent dialogs                   |
| **Dynamic**      | Manual integration              | Tools can register/unregister at runtime            |

**Analogy:** WebMCP is to browser tools what HTTP is to web requests — the **standardization** is the value.

---

## Cross-Origin Tool Calls

WebMCP enables an agent on one domain to call tools on another domain via iframe embedding:

```
┌─────────────────────────────────────────────────────────────┐
│  agent.example.com (HOST)                                   │
│                                                             │
│  ┌─────────────────────┐  ┌─────────────────────┐           │
│  │ iframe: united.com  │  │ iframe: doordash.com│           │
│  │ ✈️ book_flight      │  │ 🍕 order_food       │           │
│  │ 📋 check_status     │  │ 🛒 view_cart        │           │
│  └─────────────────────┘  └─────────────────────┘           │
│           ↑                        ↑                        │
│           └─────── postMessage ────┘                        │
└─────────────────────────────────────────────────────────────┘
```

### Security Model

| Layer                | Protection         | How                                                     |
| -------------------- | ------------------ | ------------------------------------------------------- |
| **CORS**             | ✅ Not an issue    | `postMessage` bypasses CORS (designed for cross-origin) |
| **Iframe Embedding** | ⚠️ Site must allow | `X-Frame-Options` / CSP can block embedding             |
| **Same-Origin**      | ✅ Isolated        | Tools run in their own context (own cookies/DOM)        |
| **Consent**          | ✅ User approves   | Consent dialog before each tool execution               |

### Key Points

- **Websites opt-in** by allowing iframe embedding + including the polyfill
- **postMessage** is the browser's official cross-origin communication API
- **Tools execute in their origin** — a tool on `shop.com` accesses `shop.com`'s session
- **User consent** is the final security gate for each action

---

## Agent-in-the-Loop Flow

When an LLM agent is integrated, the flow follows these three phases:

### Summary

| Phase            | Location        | What Happens                                                               |
| ---------------- | --------------- | -------------------------------------------------------------------------- |
| **1. Discovery** | Website → Agent | Agent fetches tool list and schemas from website via `tools/list`          |
| **2. Decision**  | Agent ↔ LLM     | LLM analyzes user intent and decides which tool(s) to call                 |
| **3. Execution** | Website         | Tool handler runs in webpage context (has access to DOM, cookies, session) |

**Key insight:** The agent only **orchestrates** - it never executes the tools directly. Tools always run inside the website's iframe context.
