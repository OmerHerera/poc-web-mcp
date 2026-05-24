# WebMCP - Web Model Context Protocol

A proof-of-concept implementation that brings MCP (Model Context Protocol) to the browser, allowing websites to expose tools that AI agents can discover and invoke.

## Overview

WebMCP enables **client-side MCP** where:

- Websites register tools via `navigator.modelContext` API
- A host application discovers and invokes these tools
- Communication happens via `postMessage` (no server required)

```
┌─────────────────────────────────────────────────────────┐
│  HOST (HTML page)                                       │
│  ┌─────────────────┐      ┌───────────────────────┐     │
│  │  Agent UI       │      │  Mock LLM (optional)  │     │
│  │  - Manual mode  │─────▶│  Pattern-based tool   │     │
│  │  - Agent mode   │◀─────│  selection            │     │
│  └────────┬────────┘      └───────────────────────┘     │
│           │ WebMCP Client                               │
│           │ (JSON-RPC over postMessage)                 │
└───────────┼─────────────────────────────────────────────┘
            │
            ▼ postMessage
┌─────────────────────────────────────────────────────────┐
│  WEBPAGE (iframe)                                       │
│  ┌─────────────────────────────────────────────────┐    │
│  │  Polyfill (navigator.modelContext)              │    │
│  │  - Tool registry                                │    │
│  │  - JSON-RPC message router                      │    │
│  │  - Consent management                           │    │
│  └─────────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────────┐    │
│  │  Registered Tools (JavaScript functions)        │    │
│  │  - calculator, text_transform, get_page_info... │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open <http://localhost:5173/src/host/> in your browser.

## Usage

### Manual Mode (Default)

1. Click **Connect** to connect to the demo page
2. Browse available tools in the left panel
3. Select a tool and fill in parameters
4. Click **Execute Tool** to invoke

### Agent Mode

1. Connect to a WebMCP-enabled page
2. Click the **🧠 Agent** toggle
3. Type natural language requests:
   - "Calculate 25 \* 4"
   - "Uppercase hello world"
   - "Reverse this is a test"
   - "Count words in The quick brown fox"
4. The mock LLM will select and invoke appropriate tools

## Project Structure

```
src/
├── host/                    # Agent host application
│   ├── index.html          # UI with Manual/Agent modes
│   └── agent.js            # UI logic + MockLLMAgent
├── client/
│   └── webmcp-client.js    # JSON-RPC client over postMessage
├── polyfill/
│   └── navigator-model-context.js  # Implements navigator.modelContext
└── demo-site/
    ├── index.html          # Example WebMCP-enabled page
    └── tools.js            # Demo tool registrations
```

## How It Works

### Traditional MCP vs WebMCP

| Aspect         | Traditional MCP                | WebMCP                      |
| -------------- | ------------------------------ | --------------------------- |
| Server         | Separate process (Node/Python) | Browser (webpage in iframe) |
| Transport      | stdio / HTTP                   | `window.postMessage`        |
| Tool execution | Server-side                    | Client-side (in browser)    |
| Protocol       | JSON-RPC 2.0                   | JSON-RPC 2.0 (same)         |

### Registering Tools

Websites register tools using the polyfill API:

```javascript
navigator.modelContext.registerTool({
  name: 'calculator',
  description: 'Perform mathematical calculations',
  inputSchema: {
    type: 'object',
    properties: {
      expression: { type: 'string', description: 'Math expression' },
    },
    required: ['expression'],
  },
  handler: async ({ expression }) => {
    const result = evaluate(expression);
    return { result };
  },
});
```

### Mock LLM Agent

The current implementation uses pattern matching to simulate LLM behavior:

```javascript
// User: "calculate 15 * 7"
// → MockLLM detects "calculate" keyword
// → Calls calculator tool with expression "15 * 7"
// → Returns formatted result
```

## Adding a Real LLM

To replace the mock with a real LLM, modify `MockLLMAgent.processMessage()`:

```javascript
async processMessage(userMessage, availableTools) {
  // Convert tools to LLM format
  const toolSchemas = availableTools.map(t => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema
    }
  }));

  // Call your LLM API
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'gpt-4',
      messages: [{ role: 'user', content: userMessage }],
      tools: toolSchemas,
      tool_choice: 'auto'
    })
  });

  const data = await response.json();
  // Parse tool calls from response...
}
```

### LLM Options

| Option                         | Pros                 | Cons                       |
| ------------------------------ | -------------------- | -------------------------- |
| Direct API (OpenAI, Anthropic) | Simple setup         | API key exposed in browser |
| Backend proxy                  | Secure, customizable | Requires server            |
| Browser-local (WebLLM)         | Private, no network  | Limited models, slower     |

## API Reference

### navigator.modelContext

```javascript
// Register a tool
navigator.modelContext.registerTool({
  name: string,
  description: string,
  inputSchema: JSONSchema,
  handler: async (args) => result,
  handler: async (args) => result,
});

// Unregister a tool
navigator.modelContext.unregisterTool(name);

// Get registered tools (for debugging)
navigator.modelContext.getRegisteredTools();

// Set consent handler for tool invocations
navigator.modelContext.setConsentHandler(async (toolName, args) => {
  return confirm(`Allow ${toolName}?`);
});
```

### WebMCPClient

```javascript
const client = new WebMCPClient();

// Connect to iframe
await client.connect(iframeElement, timeout);

// Get available tools
const tools = client.getTools();

// Call a tool
const result = await client.callTool('calculator', { expression: '2+2' });

// Disconnect
client.disconnect();
```

## License

MIT
