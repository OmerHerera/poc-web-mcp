/**
 * WebMCP Client - Communicates with browser pages implementing navigator.modelContext
 *
 * This client uses JSON-RPC 2.0 over postMessage to discover and invoke
 * tools registered by web pages.
 */

export class WebMCPClient {
  constructor() {
    this.pendingRequests = new Map();
    this.requestId = 0;
    this.tools = [];
    this.isConnected = false;
    this.targetFrame = null;

    // Event handlers
    this.onToolsChanged = null;
    this.onReady = null;
    this.onDisconnect = null;

    // Bind message handler
    this._handleMessage = this._handleMessage.bind(this);
  }

  /**
   * Connect to a webpage iframe that implements WebMCP
   * @param {HTMLIFrameElement} iframe - The iframe element to connect to
   * @param {number} timeout - Connection timeout in ms
   * @returns {Promise<Object>} Server capabilities
   */
  async connect(iframe, timeout = 5000) {
    return new Promise((resolve, reject) => {
      this.targetFrame = iframe;

      // Listen for messages
      window.addEventListener('message', this._handleMessage);

      // Set connection timeout
      const timeoutId = setTimeout(() => {
        window.removeEventListener('message', this._handleMessage);
        reject(new Error('Connection timeout'));
      }, timeout);

      // Wait for ready notification, then initialize
      this._onceReady = async () => {
        clearTimeout(timeoutId);
        try {
          const result = await this._sendRequest('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: {
              name: 'WebMCP Host',
              version: '1.0.0',
            },
          });

          this.isConnected = true;

          // Fetch initial tool list
          await this.refreshTools();

          resolve(result);
        } catch (error) {
          reject(error);
        }
      };
    });
  }

  /**
   * Disconnect from the current webpage
   */
  disconnect() {
    window.removeEventListener('message', this._handleMessage);
    this.targetFrame = null;
    this.isConnected = false;
    this.tools = [];
    this.pendingRequests.clear();

    if (this.onDisconnect) {
      this.onDisconnect();
    }
  }

  /**
   * Refresh the list of available tools
   * @returns {Promise<Array>} List of tool definitions
   */
  async refreshTools() {
    const response = await this._sendRequest('tools/list', {});
    this.tools = response.tools || [];
    return this.tools;
  }

  /**
   * Get the current list of tools
   * @returns {Array} List of tool definitions
   */
  getTools() {
    return this.tools;
  }

  /**
   * Call a tool with the given arguments
   * @param {string} name - Tool name
   * @param {Object} args - Tool arguments
   * @returns {Promise<Object>} Tool result
   */
  async callTool(name, args = {}) {
    if (!this.isConnected) {
      throw new Error('Not connected to a WebMCP page');
    }

    const result = await this._sendRequest('tools/call', {
      name,
      arguments: args,
    });

    return result;
  }

  /**
   * Ping the connected page to check if it's still responsive
   * @returns {Promise<boolean>}
   */
  async ping() {
    try {
      await this._sendRequest('ping', {});
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Internal: Handle incoming messages
   */
  _handleMessage(event) {
    try {
      // console.log('[WebMCP Client] Received message:', event.data);
      // Ignore messages not from our target iframe
      if (this.targetFrame && event.source !== this.targetFrame.contentWindow) {
        return;
      }

      const message = event.data;

      // Validate JSON-RPC message structure
      if (
        !message ||
        typeof message !== 'object' ||
        message.jsonrpc !== '2.0'
      ) {
        return;
      }

      // Additional validation - must have either method (notification) or id (response)
      if (!message.method && message.id === undefined) {
        return;
      }

      console.log('[WebMCP Client] Received:', message);

      // Handle notifications
      if (message.method) {
        this._handleNotification(message);
        return;
      }

      // Handle responses
      if (message.id !== undefined) {
        const pending = this.pendingRequests.get(message.id);
        if (pending) {
          this.pendingRequests.delete(message.id);

          if (message.error) {
            const errMsg =
              (message.error && message.error.message) ||
              JSON.stringify(message.error || 'Unknown error');
            pending.reject(new Error(errMsg));
          } else {
            pending.resolve(message.result);
          }
        }
      }
    } catch (err) {
      console.error('[WebMCP Client] Error handling message:', err, event.data);
    }
  }

  /**
   * Internal: Handle notifications
   */
  _handleNotification(message) {
    switch (message.method) {
      case 'notifications/ready':
        console.log('[WebMCP Client] Page ready:', message.params);
        if (this._onceReady) {
          this._onceReady();
          this._onceReady = null;
        }
        if (this.onReady) {
          this.onReady(message.params);
        }
        break;

      case 'notifications/tools/list_changed':
        console.log('[WebMCP Client] Tools changed, refreshing...');
        this.refreshTools().then(() => {
          if (this.onToolsChanged) {
            this.onToolsChanged(this.tools);
          }
        });
        break;
    }
  }

  /**
   * Internal: Send a JSON-RPC request
   */
  _sendRequest(method, params) {
    return new Promise((resolve, reject) => {
      if (!this.targetFrame || !this.targetFrame.contentWindow) {
        reject(new Error('No target frame'));
        return;
      }

      const id = ++this.requestId;
      const message = {
        jsonrpc: '2.0',
        id,
        method,
        params,
      };

      // Store pending request
      this.pendingRequests.set(id, { resolve, reject });

      // Set timeout for request
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error(`Request timeout: ${method}`));
        }
      }, 10000);

      // Send message
      // console.log('sending message', message);
      this.targetFrame.contentWindow.postMessage(message, '*');
    });
  }
}

export default WebMCPClient;
