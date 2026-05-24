/**
 * WebMCP Polyfill - Implements navigator.modelContext API
 *
 * This polyfill allows websites to register tools that can be discovered
 * and invoked by AI agents through a standardized interface.
 */

class ModelContextRegistry {
  constructor() {
    this.tools = new Map();
    this.resources = new Map();
    this.pendingRequests = new Map();
    this.requestId = 0;
    this.consentHandler = null;

    // Listen for incoming JSON-RPC messages from the host
    window.addEventListener('message', this._handleMessage.bind(this));

    // Notify host that WebMCP is ready
    this._notifyReady();
  }

  /**
   * Register a tool that can be invoked by agents
   * @param {Object} toolDefinition - Tool definition object
   * @param {string} toolDefinition.name - Unique tool name
   * @param {string} toolDefinition.description - Human-readable description
   * @param {Object} toolDefinition.inputSchema - JSON Schema for input validation
   * @param {Function} toolDefinition.handler - Async function to execute
   */
  registerTool({ name, description, inputSchema, handler }) {
    if (!name || typeof name !== 'string') {
      throw new Error('Tool name is required and must be a string');
    }
    if (typeof handler !== 'function') {
      throw new Error('Tool handler must be a function');
    }

    this.tools.set(name, {
      name,
      description: description || '',
      inputSchema: inputSchema || { type: 'object', properties: {} },
      handler,
    });

    // Notify host about the new tool
    this._postMessage({
      jsonrpc: '2.0',
      method: 'notifications/tools/list_changed',
    });

    console.log(`[WebMCP] Tool registered: ${name}`);
    return true;
  }

  /**
   * Unregister a previously registered tool
   * @param {string} name - Tool name to unregister
   */
  unregisterTool(name) {
    const deleted = this.tools.delete(name);
    if (deleted) {
      this._postMessage({
        jsonrpc: '2.0',
        method: 'notifications/tools/list_changed',
      });
      console.log(`[WebMCP] Tool unregistered: ${name}`);
    }
    return deleted;
  }

  /**
   * Get list of all registered tools (for debugging)
   */
  getRegisteredTools() {
    return Array.from(this.tools.values()).map(
      ({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      }),
    );
  }

  /**
   * Set a custom consent handler for tool invocations
   * @param {Function} handler - Function that returns Promise<boolean>
   */
  setConsentHandler(handler) {
    this.consentHandler = handler;
  }

  /**
   * Internal: Handle incoming messages from host
   */
  async _handleMessage(event) {
    // Ignore messages from same window (like Vite HMR)
    if (event.source === window) {
      return;
    }

    const message = event.data;

    // Validate JSON-RPC structure
    if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0') {
      return;
    }

    // Must have method and id for a request
    if (!message.method || message.id === undefined) {
      return;
    }

    console.log('[WebMCP Polyfill] Received request:', message);

    // Handle JSON-RPC request
    const response = await this._handleRequest(message);
    if (response) {
      console.log('[WebMCP Polyfill] Sending response:', response);
      this._postMessage(response);
    }
  }

  /**
   * Internal: Process JSON-RPC requests
   */
  async _handleRequest(request) {
    const { id, method, params } = request;

    try {
      let result;

      switch (method) {
        case 'initialize':
          result = {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: { listChanged: true },
            },
            serverInfo: {
              name: 'WebMCP Browser Runtime',
              version: '1.0.0',
            },
          };
          break;

        case 'tools/list':
          result = {
            tools: Array.from(this.tools.values()).map(
              ({ name, description, inputSchema }) => ({
                name,
                description,
                inputSchema,
              }),
            ),
          };
          break;

        case 'tools/call':
          result = await this._executeTool(params.name, params.arguments);
          break;

        case 'ping':
          result = {};
          break;

        default:
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32601,
              message: `Method not found: ${method}`,
            },
          };
      }

      return {
        jsonrpc: '2.0',
        id,
        result,
      };
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: error.message,
        },
      };
    }
  }

  /**
   * Internal: Execute a tool with consent check
   */
  async _executeTool(name, args) {
    const tool = this.tools.get(name);

    if (!tool) {
      throw new Error(`Tool not found: ${name}`);
    }

    // Human-in-the-loop consent
    const hasConsent = await this._requestConsent(name, args);
    if (!hasConsent) {
      throw new Error('User denied tool execution');
    }

    // Execute the tool handler
    const result = await tool.handler(args);

    return {
      content: [
        {
          type: 'text',
          text:
            typeof result === 'string'
              ? result
              : JSON.stringify(result, null, 2),
        },
      ],
    };
  }

  /**
   * Internal: Request user consent for tool execution
   */
  async _requestConsent(toolName, args) {
    // If custom consent handler is set, use it
    if (this.consentHandler) {
      return await this.consentHandler(toolName, args);
    }

    // Default: use browser confirm dialog
    return window.confirm(
      `Allow agent to execute tool "${toolName}"?\n\nArguments: ${JSON.stringify(args, null, 2)}`,
    );
  }

  /**
   * Internal: Post message to parent/host
   */
  _postMessage(message) {
    // If in iframe, post to parent; otherwise broadcast
    const target = window.parent !== window ? window.parent : window;
    target.postMessage(message, '*');
  }

  /**
   * Internal: Notify host that WebMCP is ready
   */
  _notifyReady() {
    this._postMessage({
      jsonrpc: '2.0',
      method: 'notifications/ready',
      params: {
        url: window.location.href,
        title: document.title,
      },
    });
  }
}

// Install the polyfill
if (!navigator.modelContext) {
  navigator.modelContext = new ModelContextRegistry();
  console.log('[WebMCP] Polyfill installed: navigator.modelContext');
}

export default navigator.modelContext;
