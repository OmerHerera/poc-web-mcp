# WebMCP POC - Design Document

## Overview

WebMCP (Web Model Context Protocol) is a client-side extension of the standard MCP that allows websites to expose structured, agent-callable tools directly within the browser runtime.

---

## Architecture

```mermaid
flowchart TB
    subgraph HOST["HOST APPLICATION"]
        subgraph AgentUI["Agent UI host/index.html"]
            ModeToggle["Mode Toggle<br/>• Manual<br/>• Agent"]
            ToolPanel["Tool Panel<br/>• Discovery<br/>• Selection"]
            ChatPanel["Chat Panel<br/>• Natural Language<br/>• Conversation History"]
            ResultsPanel["Results Panel<br/>• JSON Response<br/>• Error Display"]
        end

        subgraph AgentLogic["Agent Logic agent.js"]
            MockLLM["MockLLMAgent<br/>• Pattern Matching<br/>• Tool Selection"]
            RealLLM["Real LLM (future)<br/>• OpenAI/Anthropic<br/>• API Integration"]
        end

        subgraph Client["WebMCP Client <br /> webmcp-client.js"]
            ConnMgr["Connection<br/>Manager"]
            ReqHandler["Request &<br/>Response<br/>Handler"]
            ToolMgmt["Tool Management<br/>• getTools<br/>• callTool"]
        end

        AgentUI --> AgentLogic
        AgentLogic --> Client
    end

    Client <-->|"postMessage<br/>JSON-RPC 2.0"| Polyfill

    subgraph WEBPAGE["WEBMCP-ENABLED WEBPAGE"]
        subgraph Polyfill["Polyfill navigator-model-context.js"]
            Registry["Tool<br/>Registry"]
            Router["Message<br/>Router<br/>JSON-RPC"]
            Consent["Consent<br/>Manager<br/>Human-in-the-loop"]
        end

        subgraph DemoSite["Demo Site<br/>tools.js"]
            Calculator["calculator"]
            TextTransform["text_transform"]
            GetPageInfo["get_page_info"]
            CreateTodo["create_todo"]
        end

        DemoSite --> Polyfill
    end

    style HOST fill:#1e293b,stroke:#667eea,color:#e2e8f0
    style WEBPAGE fill:#0f172a,stroke:#10b981,color:#e2e8f0
    style AgentUI fill:#334155,stroke:#667eea,color:#e2e8f0
    style AgentLogic fill:#334155,stroke:#818cf8,color:#e2e8f0
    style Client fill:#334155,stroke:#667eea,color:#e2e8f0
    style Polyfill fill:#1e293b,stroke:#10b981,color:#e2e8f0
    style DemoSite fill:#1e293b,stroke:#10b981,color:#e2e8f0
```

---

## Components

### 1. Host Application (`src/host/`)

| File         | Purpose                                                |
| ------------ | ------------------------------------------------------ |
| `index.html` | Agent UI with mode toggle, tool panel, chat panel      |
| `agent.js`   | UI logic, MockLLMAgent, mode switching, chat functions |

**Responsibilities:**

- Display available tools from connected page
- **Manual Mode:** User selects tools and fills parameters
- **Agent Mode:** Natural language chat with MockLLM tool selection
- Show execution results
- Manage connection lifecycle

**UI Modes:**

| Mode   | Description                                        |
| ------ | -------------------------------------------------- |
| Manual | User browses tools, fills inputs, clicks Execute   |
| Agent  | User types natural language, MockLLM selects tools |

### 2. WebMCP Client (`src/client/`)

| File               | Purpose                          |
| ------------------ | -------------------------------- |
| `webmcp-client.js` | JSON-RPC client over postMessage |

**Key Methods:**

```javascript
connect(iframe, timeout); // Establish connection
disconnect(); // Close connection
refreshTools(); // Fetch tool list
callTool(name, args); // Execute a tool
ping(); // Health check
```

### 3. Polyfill (`src/polyfill/`)

| File                         | Purpose                                 |
| ---------------------------- | --------------------------------------- |
| `navigator-model-context.js` | Implements `navigator.modelContext` API |

**Key API:**

```javascript
navigator.modelContext.registerTool({
  name,
  description,
  inputSchema,
  handler,
});
navigator.modelContext.unregisterTool(name);
navigator.modelContext.getRegisteredTools();
navigator.modelContext.setConsentHandler(fn);
```

### 4. Demo Site (`src/demo-site/`)

| File         | Purpose                             |
| ------------ | ----------------------------------- |
| `index.html` | Example webpage with WebMCP enabled |
| `tools.js`   | Tool definitions and registrations  |

---

## Communication Flow

### Connection Sequence

```mermaid
sequenceDiagram
    participant Host as Host (Agent UI)
    participant Client as WebMCP Client
    participant Polyfill as navigator.modelContext
    participant Tools as Registered Tools

    Host->>Client: connect(iframe)
    Note over Client: Listen for postMessage

    Polyfill->>Client: notifications/ready
    Client->>Polyfill: initialize (JSON-RPC)
    Polyfill-->>Client: capabilities, serverInfo

    Client->>Polyfill: tools/list
    Polyfill->>Tools: getRegisteredTools()
    Tools-->>Polyfill: [tool definitions]
    Polyfill-->>Client: { tools: [...] }

    Client-->>Host: Connection established
    Host->>Host: Render tool list
```

### Tool Invocation Sequence (Manual Mode)

```mermaid
sequenceDiagram
    participant User
    participant Host as Host (Agent UI)
    participant Client as WebMCP Client
    participant Polyfill as navigator.modelContext
    participant Tool as Tool Handler
    participant Consent as Consent Dialog

    User->>Host: Select tool & fill inputs
    User->>Host: Click "Execute Tool"
    Host->>Client: callTool(name, args)
    Client->>Polyfill: tools/call { name, arguments }

    Polyfill->>Consent: Show consent dialog
    Note over Consent: "Allow agent to execute 'calculator'?"

    alt User Allows
        User->>Consent: Click "Allow"
        Consent-->>Polyfill: true
        Polyfill->>Tool: handler(args)
        Tool-->>Polyfill: result
        Polyfill-->>Client: { content: [{ type: "text", text: "..." }] }
        Client-->>Host: result
        Host->>Host: Show result panel
    else User Denies
        User->>Consent: Click "Deny"
        Consent-->>Polyfill: false
        Polyfill-->>Client: error: "User denied tool execution"
        Client-->>Host: throw Error
        Host->>Host: Show error
    end
```

### Tool Invocation Sequence (Agent Mode)

```mermaid
sequenceDiagram
    participant User
    participant ChatUI as Chat Panel
    participant Agent as MockLLMAgent
    participant Client as WebMCP Client
    participant Polyfill as navigator.modelContext
    participant Tool as Tool Handler

    User->>ChatUI: "Calculate 25 * 4"
    ChatUI->>Agent: processMessage(message, tools)

    Note over Agent: Pattern matching:<br/>"calculate" → calculator tool
    Agent-->>ChatUI: { thinking, toolCalls }
    ChatUI->>ChatUI: Display "💭 Thinking..."

    loop For each tool call
        ChatUI->>ChatUI: Display "🔧 Calling: calculator"
        ChatUI->>Client: callTool("calculator", {expression: "25 * 4"})
        Client->>Polyfill: tools/call { name, arguments }
        Polyfill->>Tool: handler(args)
        Tool-->>Polyfill: { result: 100 }
        Polyfill-->>Client: result
        Client-->>ChatUI: result
        ChatUI->>ChatUI: Display "✅ Result: 100"
    end

    ChatUI->>Agent: generateFinalResponse(toolName, result)
    Agent-->>ChatUI: "The result is **100**"
    ChatUI->>ChatUI: Display agent response
```

### Tool Registration Flow

```mermaid
sequenceDiagram
    participant Page as Web Page
    participant Tools as tools.js
    participant Polyfill as navigator.modelContext
    participant Client as WebMCP Client (if connected)

    Page->>Tools: Load script
    Tools->>Polyfill: registerTool({ name, handler, ... })
    Polyfill->>Polyfill: Store in registry

    alt Client Connected
        Polyfill->>Client: notifications/tools/list_changed
        Client->>Polyfill: tools/list
        Polyfill-->>Client: Updated tool list
    end
```

---

## Agent Mode

The host supports two modes for tool invocation:

### Manual Mode (Default)

User directly selects tools, fills parameters, and clicks Execute.

### Agent Mode (Chat Interface)

User types natural language, and an agent (Mock or Real LLM) decides which tools to call.

```
┌─────────────────────────────────────────────────────────┐
│  User: "Calculate 25 * 4"                               │
│                          ↓                              │
│  ┌─────────────────────────────────────────────────┐   │
│  │  MockLLMAgent / Real LLM                        │   │
│  │                                                 │   │
│  │  1. Analyze message                             │   │
│  │  2. Match to available tools                    │   │
│  │  3. Extract parameters                          │   │
│  │  4. Return: { toolCalls: [...] }                │   │
│  └─────────────────────────────────────────────────┘   │
│                          ↓                              │
│  client.callTool("calculator", {expression: "25*4"})   │
│                          ↓                              │
│  Display result to user                                 │
└─────────────────────────────────────────────────────────┘
```

### MockLLMAgent (Current Implementation)

Uses pattern matching to simulate LLM behavior:

```javascript
class MockLLMAgent {
  async processMessage(userMessage, availableTools) {
    // Pattern matching to detect intent
    if (message.includes('calculate') || /\d+\s*[+\-*/]/.test(message)) {
      return { toolCalls: [{ name: 'calculator', arguments: {...} }] };
    }
    if (message.includes('uppercase') || message.includes('lowercase')) {
      return { toolCalls: [{ name: 'text_transform', arguments: {...} }] };
    }
    // ...
  }
}
```

| Input Pattern                  | Tool Selected    |
| ------------------------------ | ---------------- |
| "calculate", "compute", math   | `calculator`     |
| "uppercase", "lowercase", etc. | `text_transform` |
| "page info", "what page"       | `get_page_info`  |
| "todo", "task", "remind"       | `create_todo`    |

### Real LLM Integration (Future)

Replace MockLLMAgent with actual LLM API calls:

```javascript
class RealLLMAgent {
  async processMessage(userMessage, availableTools) {
    // Convert tools to OpenAI function format
    const tools = availableTools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    }));

    // Call LLM API
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4',
        messages: [{ role: 'user', content: userMessage }],
        tools,
        tool_choice: 'auto',
      }),
    });

    // Parse tool calls from response
    const data = await response.json();
    const toolCalls =
      data.choices[0].message.tool_calls?.map((tc) => ({
        name: tc.function.name,
        arguments: JSON.parse(tc.function.arguments),
      })) || [];

    return { toolCalls };
  }
}
```

### LLM Integration Options

| Option                 | Pros                      | Cons                       |
| ---------------------- | ------------------------- | -------------------------- |
| Direct API call        | Simple, no backend needed | API key exposed in browser |
| Backend proxy          | Secure, customizable      | Requires server            |
| Browser-local (WebLLM) | Private, no network       | Limited models, slower     |

---

## Data Layer (JSON-RPC 2.0)

### Request Format

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "calculator",
    "arguments": { "expression": "2 + 2" }
  }
}
```

### Response Format

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      { "type": "text", "text": "{ \"expression\": \"2 + 2\", \"result\": 4 }" }
    ]
  }
}
```

### Error Format

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32603,
    "message": "User denied tool execution"
  }
}
```

### Supported Methods

| Method                             | Direction       | Description             |
| ---------------------------------- | --------------- | ----------------------- |
| `initialize`                       | Client → Server | Initialize connection   |
| `tools/list`                       | Client → Server | Get registered tools    |
| `tools/call`                       | Client → Server | Execute a tool          |
| `ping`                             | Client → Server | Health check            |
| `notifications/ready`              | Server → Client | Page ready notification |
| `notifications/tools/list_changed` | Server → Client | Tools updated           |

---

## Tool Schema

### Registration Schema

```javascript
{
  name: string,           // Unique identifier
  description: string,    // Human-readable description
  inputSchema: {          // JSON Schema for validation
    type: "object",
    properties: {
      paramName: {
        type: "string" | "number" | "boolean",
        description: string,
        enum?: string[],   // Optional: fixed choices
        default?: any      // Optional: default value
      }
    },
    required: string[]     // Required parameter names
  },
  handler: async (args) => result  // Execution function
}
```

### Example Tool

```javascript
navigator.modelContext.registerTool({
  name: 'calculator',
  description: 'Perform mathematical calculations',
  inputSchema: {
    type: 'object',
    properties: {
      expression: {
        type: 'string',
        description: 'Math expression, e.g., "2 + 2 * 3"',
      },
    },
    required: ['expression'],
  },
  handler: async ({ expression }) => {
    const result = evaluate(expression);
    return { expression, result };
  },
});
```

---

## Security Model

### Contextual Security

```
┌─────────────────────────────────────────────────┐
│                   HOST                           │
│  ┌───────────────────────────────────────────┐  │
│  │ Can only interact with connected iframe   │  │
│  │ Cannot access other tabs/windows          │  │
│  └───────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────┐
│              IFRAME (sandboxed)                  │
│  ┌───────────────────────────────────────────┐  │
│  │ Tools execute in page's JS context        │  │
│  │ Consent required per invocation           │  │
│  │ No cross-origin access                    │  │
│  └───────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

### Human-in-the-Loop

Every tool invocation shows a consent dialog:

```
┌─────────────────────────────────────┐
│  🤖 Agent Tool Request              │
│                                     │
│  An AI agent wants to execute:      │
│  ┌─────────────────────────────┐   │
│  │ calculator                   │   │
│  │ { "expression": "2 + 2" }   │   │
│  └─────────────────────────────┘   │
│                                     │
│  Do you want to allow this action?  │
│                                     │
│        [Deny]        [Allow]        │
└─────────────────────────────────────┘
```

---

## File Structure

```
poc-web-mcp/
├── package.json
├── vite.config.js
├── DESIGN.md                          # This document
├── README.md                          # Setup & usage guide
│
└── src/
    ├── polyfill/
    │   └── navigator-model-context.js # Core API polyfill
    │
    ├── client/
    │   └── webmcp-client.js           # JSON-RPC client
    │
    ├── demo-site/
    │   ├── index.html                 # Demo webpage
    │   └── tools.js                   # Tool registrations
    │
    └── host/
        ├── index.html                 # Agent UI (Manual + Agent modes)
        └── agent.js                   # UI logic + MockLLMAgent
```

---

## Complete Tool Lifecycle

This section explains the entire journey of a tool from registration to execution.

### Phase 1: Tool Registration (Webpage Side)

**Where:** `src/demo-site/tools.js` → `src/polyfill/navigator-model-context.js`

```
1. Webpage loads tools.js
2. tools.js imports the polyfill
3. Polyfill creates navigator.modelContext API
4. tools.js calls registerTool() for each tool
5. Polyfill stores tool in Map: { name → { handler, schema, ... } }
6. Polyfill sends "notifications/ready" via postMessage
```

**Code path:**

```javascript
// tools.js
navigator.modelContext.registerTool({
  name: 'calculator',
  handler: async ({ expression }) => evaluate(expression)  // ← Handler stored here
});

// navigator-model-context.js
registerTool({ name, handler, ... }) {
  this.tools.set(name, { name, handler, ... });  // ← Stored in registry
}
```

### Phase 2: Tool Discovery (Host Side)

**Where:** `src/host/agent.js` → `src/client/webmcp-client.js`

```
1. User clicks "Connect"
2. Host loads webpage in iframe
3. Client listens for "notifications/ready"
4. Client sends "initialize" request
5. Client sends "tools/list" request
6. Polyfill returns list of registered tools (without handlers)
7. Host renders tool cards in UI
```

**Code path:**

```javascript
// agent.js
await client.connect(iframe);
renderTools(client.getTools());

// webmcp-client.js
async refreshTools() {
  const response = await this._sendRequest('tools/list', {});
  this.tools = response.tools;  // ← Only metadata, no handlers
}
```

### Phase 3: Tool Invocation

**Manual Mode:**

```
1. User selects tool card
2. User fills input form
3. User clicks "Execute"
4. Host calls client.callTool(name, args)
5. Client sends JSON-RPC "tools/call" via postMessage
6. Polyfill receives, finds handler, executes it
7. Result sent back via postMessage
8. Host displays result
```

**Agent Mode:**
s result

```

**Agent Mode:**

```

1. User types: "Calculate 25 \* 4"
2. MockLLMAgent.processMessage() analyzes text
3. Pattern matching selects 'calculator' tool
4. Agent extracts args: { expression: "25 \* 4" }
5. Host calls client.callTool('calculator', args)
   6-8. Same as Manual Mode
6. Agent formats response: "The result is 100"

```

### Where Does Each Part Run?

```

┌─────────────────────────────────────────────────────────┐
│ HOST CONTEXT (host/index.html) │
│ │
│ • Agent UI rendering │
│ • Mode switching (Manual/Agent) │
│ • MockLLMAgent pattern matching │
│ • WebMCP Client (sends postMessage) │
│ • Result display │
└─────────────────────────────────────────────────────────┘
│
│ postMessage (JSON-RPC)
│
▼
┌─────────────────────────────────────────────────────────┐
│ IFRAME CONTEXT (demo-site/index.html) │
│ │
│ • Tool registration (tools.js) │
│ • Tool handler storage (polyfill registry) │
│ • JSON-RPC message routing (polyfill) │
│ • TOOL EXECUTION (handler functions run HERE) │
│ • Access to webpage DOM, state, APIs │
└─────────────────────────────────────────────────────────┘

````

**Key insight:** The tool handlers execute **inside the iframe** where they were registered, giving them access to that page's context (DOM, cookies, JavaScript state, etc.).

---

## State Machines

### Connection State

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Connecting: connect()
    Connecting --> Connected: ready notification
    Connecting --> Disconnected: timeout
    Connected --> Disconnected: disconnect()
    Connected --> Disconnected: error
`    Disconnected --> Connecting: connect()
    Connecting --> Connected: ready notification
    Connecting --> Disconnected: timeout
    Connected --> Disconnected: disconnect()
    Connected --> Disconnected: error
```

### Tool Execution State

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Executing: callTool()
    Executing --> WaitingConsent: show dialog
    WaitingConsent --> Running: user allows
    WaitingConsent --> Idle: user denies
    Running --> Idle: success/error
```

---

## Differences from Standard MCP

| Aspect          | Standard MCP           | WebMCP                       |
| --------------- | ---------------------- | ---------------------------- |
| **Runtime**     | Backend server         | Browser tab                  |
| **Transport**   | stdio, HTTP, WebSocket | postMessage                  |
| **Execution**   | Server-side            | Client-side JavaScript       |
| **Security**    | API keys, auth tokens  | Same-origin, consent dialogs |
| **Use Case**    | Headless automation    | Interactive web tasks        |
| **Tool Access** | Files, APIs, databases | DOM, page context            |

---

## Future Enhancements

1. **Schema Validation** - Validate inputs against JSON Schema before execution
2. **Tool Metadata** - Add categories, icons, rate limits
3. **Batch Execution** - Execute multiple tools in sequence
4. **Resource Support** - Expose page data as MCP resources
5. **Prompt Templates** - Pre-defined prompts for common actions
6. **Cross-Tab Communication** - Connect to multiple pages simultaneously
````
