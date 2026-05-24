/**
 * Agent Host - Main UI logic for the WebMCP agent interface
 *
 * This connects to a webpage via iframe, discovers available tools,
 * and allows invoking them through the UI.
 *
 * Supports two modes:
 * - Manual: User selects and invokes tools directly
 * - Agent: Mock LLM processes natural language and calls tools automatically
 */

import { WebMCPClient } from '../client/webmcp-client.js';

// =============================================================================
// Mock LLM Agent - Simulates LLM tool selection and responses
// =============================================================================

class MockLLMAgent {
  constructor(client) {
    this.client = client;
  }

  /**
   * Process a user message and determine tool calls
   * This simulates what an LLM would do: analyze intent, select tools, generate responses
   */
  async processMessage(userMessage, availableTools) {
    const message = userMessage.toLowerCase();
    const result = {
      thinking: '',
      toolCalls: [],
      response: '',
    };

    // Pattern matching to simulate LLM intelligence
    if (this._matchesCalculator(message)) {
      const expression = this._extractExpression(userMessage);
      result.thinking = `The user wants to perform a calculation. I'll use the calculator tool with expression: "${expression}"`;
      result.toolCalls.push({
        name: 'calculator',
        arguments: { expression },
      });
    } else if (this._matchesTextTransform(message)) {
      const { text, operation } = this._extractTextTransform(
        userMessage,
        message,
      );
      result.thinking = `The user wants to transform text. I'll use text_transform with operation: "${operation}"`;
      result.toolCalls.push({
        name: 'text_transform',
        arguments: { text, operation },
      });
    } else if (this._matchesPageInfo(message)) {
      result.thinking = `The user wants information about the current page. I'll use get_page_info.`;
      result.toolCalls.push({
        name: 'get_page_info',
        arguments: {},
      });
    } else if (this._matchesTodo(message)) {
      const todoText = this._extractTodoText(userMessage);
      result.thinking = `The user wants to create a todo item. I'll use create_todo.`;
      result.toolCalls.push({
        name: 'create_todo',
        arguments: { text: todoText, priority: 'medium' },
      });
    } else {
      // No tool match - provide helpful response
      result.thinking = `I analyzed the request but couldn't match it to any available tools.`;
      result.response = this._generateHelpfulResponse(availableTools);
    }

    return result;
  }

  /**
   * Generate final response after tool execution
   */
  generateFinalResponse(toolName, toolResult) {
    if (toolResult.error) {
      return `I encountered an error: ${toolResult.error}`;
    }

    switch (toolName) {
      case 'calculator':
        return `The result is **${toolResult.content?.[0]?.text || toolResult.result}**`;
      case 'text_transform':
        const content = toolResult.content?.[0]?.text;
        if (typeof content === 'string') {
          return `Here's the transformed text: **${content}**`;
        }
        return `Word count analysis:\n- Words: ${content?.wordCount}\n- Characters: ${content?.characterCount}\n- Characters (no spaces): ${content?.characterCountNoSpaces}`;
      case 'get_page_info':
        const info = toolResult.content?.[0]?.text || toolResult;
        return `Page info:\n- Title: ${info.title}\n- URL: ${info.url}`;
      case 'create_todo':
        return `✅ Todo created successfully!`;
      default:
        return `Tool executed successfully. Result: ${JSON.stringify(toolResult)}`;
    }
  }

  // --- Pattern matchers ---

  _matchesCalculator(message) {
    return (
      message.includes('calculate') ||
      message.includes('compute') ||
      message.includes('math') ||
      message.includes('what is') ||
      (/[\d\s+\-*/^%()]+/.test(message) &&
        /\d/.test(message) &&
        /[+\-*/^%]/.test(message))
    );
  }

  _matchesTextTransform(message) {
    return (
      message.includes('uppercase') ||
      message.includes('lowercase') ||
      message.includes('reverse') ||
      message.includes('word count') ||
      message.includes('count words')
    );
  }

  _matchesPageInfo(message) {
    return (
      message.includes('page info') ||
      message.includes('what page') ||
      message.includes('current page') ||
      message.includes('page title')
    );
  }

  _matchesTodo(message) {
    return (
      message.includes('todo') ||
      message.includes('task') ||
      message.includes('remind') ||
      message.includes('add to list')
    );
  }

  // --- Extractors ---

  _extractExpression(message) {
    // Try to find mathematical expression
    const calcMatch = message.match(/calculate\s+(.+)/i);
    if (calcMatch) return calcMatch[1].trim();

    const computeMatch = message.match(/compute\s+(.+)/i);
    if (computeMatch) return computeMatch[1].trim();

    const whatIsMatch = message.match(/what is\s+(.+)/i);
    if (whatIsMatch) return whatIsMatch[1].trim();

    // Extract numbers and operators
    const mathMatch = message.match(/[\d\s+\-*/^%().]+/);
    if (mathMatch) return mathMatch[0].trim();

    return message;
  }

  _extractTextTransform(originalMessage, lowerMessage) {
    let operation = 'uppercase';
    let text = originalMessage;

    if (lowerMessage.includes('uppercase')) {
      operation = 'uppercase';
      text = originalMessage.replace(/uppercase\s*/i, '').trim();
    } else if (lowerMessage.includes('lowercase')) {
      operation = 'lowercase';
      text = originalMessage.replace(/lowercase\s*/i, '').trim();
    } else if (lowerMessage.includes('reverse')) {
      operation = 'reverse';
      text = originalMessage.replace(/reverse\s*/i, '').trim();
    } else if (
      lowerMessage.includes('word count') ||
      lowerMessage.includes('count words')
    ) {
      operation = 'wordcount';
      text = originalMessage
        .replace(/word count\s*/i, '')
        .replace(/count words\s*(in|of)?\s*/i, '')
        .trim();
    }

    // Clean up common prefixes
    text = text.replace(/^(the text|this|of|in)\s+/i, '').trim();
    if (!text) text = 'Hello World';

    return { text, operation };
  }

  _extractTodoText(message) {
    const todoMatch = message.match(
      /(?:todo|task|remind(?:er)?|add to list)[:\s]+(.+)/i,
    );
    if (todoMatch) return todoMatch[1].trim();
    return (
      message
        .replace(/(?:create|add|make)\s+(?:a\s+)?(?:todo|task)/i, '')
        .trim() || 'New task'
    );
  }

  _generateHelpfulResponse(tools) {
    const toolNames = tools.map((t) => `**${t.name}**`).join(', ');
    return `I'm not sure how to help with that. I can use these tools: ${toolNames}.\n\nTry asking me to:\n- "Calculate 25 * 4"\n- "Uppercase hello world"\n- "Get page info"`;
  }
}

// =============================================================================
// Main Application
// =============================================================================

// Initialize client and agent
const client = new WebMCPClient();
const mockAgent = new MockLLMAgent(client);
let selectedTool = null;
let currentMode = 'manual';

// DOM elements
const statusIndicator = document.getElementById('status-indicator');
const statusText = document.getElementById('status-text');
const toolsList = document.getElementById('tools-list');
const invocationPanel = document.getElementById('invocation-panel');
const toolInputs = document.getElementById('tool-inputs');
const invokeBtn = document.getElementById('invoke-btn');
const resultsPanel = document.getElementById('results-panel');
const resultsContent = document.getElementById('results-content');
const connectBtn = document.getElementById('connect-btn');
const urlInput = document.getElementById('url-input');
const previewFrame = document.getElementById('preview-frame');

// Set up client callbacks
client.onToolsChanged = (tools) => {
  console.log('Tools changed:', tools);
  renderTools(tools);
};

client.onDisconnect = () => {
  updateConnectionStatus(false);
  selectedTool = null;
  invocationPanel.style.display = 'none';
};

/**
 * Toggle connection to the webpage
 */
window.toggleConnection = async function () {
  if (client.isConnected) {
    client.disconnect();
    previewFrame.src = 'about:blank';
    toolsList.innerHTML = `
      <div class="empty-state">
        <div class="icon">🔌</div>
        <p>Connect to a WebMCP-enabled page to discover tools</p>
      </div>
    `;
    connectBtn.textContent = 'Connect';
    connectBtn.classList.remove('disconnect');
    return;
  }

  const url = urlInput.value.trim();
  if (!url) {
    alert('Please enter a URL');
    return;
  }

  // Load the page in iframe
  previewFrame.src = url;
  connectBtn.textContent = 'Connecting...';
  connectBtn.disabled = true;

  try {
    await client.connect(previewFrame);
    updateConnectionStatus(true);
    renderTools(client.getTools());
    connectBtn.textContent = 'Disconnect';
    connectBtn.classList.add('disconnect');
  } catch (error) {
    console.error('Connection failed:', error);
    alert(`Connection failed: ${error.message}`);
    updateConnectionStatus(false);
    connectBtn.textContent = 'Connect';
  } finally {
    connectBtn.disabled = false;
  }
};

/**
 * Update connection status UI
 */
function updateConnectionStatus(connected) {
  if (connected) {
    statusIndicator.classList.add('connected');
    statusText.textContent = 'Connected';
  } else {
    statusIndicator.classList.remove('connected');
    statusText.textContent = 'Disconnected';
  }
}

/**
 * Render the list of available tools
 */
function renderTools(tools) {
  if (!tools || tools.length === 0) {
    toolsList.innerHTML = `
      <div class="empty-state">
        <div class="icon">📭</div>
        <p>No tools registered on this page</p>
      </div>
    `;
    return;
  }

  toolsList.innerHTML = tools
    .map(
      (tool) => `
    <div class="tool-card" data-tool="${tool.name}" onclick="selectTool('${tool.name}')">
      <div class="tool-name">${tool.name}</div>
      <div class="tool-description">${tool.description}</div>
    </div>
  `,
    )
    .join('');
}

/**
 * Select a tool for invocation
 */
window.selectTool = function (toolName) {
  const tools = client.getTools();
  const tool = tools.find((t) => t.name === toolName);

  if (!tool) return;

  selectedTool = tool;

  // Update selection UI
  document.querySelectorAll('.tool-card').forEach((el) => {
    el.classList.toggle('selected', el.dataset.tool === toolName);
  });

  // Show invocation panel
  invocationPanel.style.display = 'block';

  // Generate input fields based on schema
  renderToolInputs(tool);
};

/**
 * Render input fields for the selected tool
 */
function renderToolInputs(tool) {
  const schema = tool.inputSchema || {};
  const properties = schema.properties || {};
  const required = schema.required || [];

  if (Object.keys(properties).length === 0) {
    toolInputs.innerHTML = `
      <p style="color: #64748b; font-size: 0.9em;">This tool takes no inputs</p>
    `;
    return;
  }

  let html = '';

  for (const [key, prop] of Object.entries(properties)) {
    const isRequired = required.includes(key);
    const label = `${key}${isRequired ? ' *' : ''}`;

    if (prop.enum) {
      // Dropdown for enum types
      html += `
        <div class="input-group">
          <label>${label}</label>
          <select id="input-${key}" data-key="${key}">
            ${prop.enum.map((v) => `<option value="${v}">${v}</option>`).join('')}
          </select>
          ${prop.description ? `<small style="color: #64748b; font-size: 0.8em;">${prop.description}</small>` : ''}
        </div>
      `;
    } else if (prop.type === 'boolean') {
      // Checkbox for booleans
      html += `
        <div class="input-group">
          <label>
            <input type="checkbox" id="input-${key}" data-key="${key}" ${prop.default ? 'checked' : ''}>
            ${label}
          </label>
          ${prop.description ? `<small style="color: #64748b; font-size: 0.8em;">${prop.description}</small>` : ''}
        </div>
      `;
    } else {
      // Text input for strings/numbers
      const inputType =
        prop.type === 'number' || prop.type === 'integer' ? 'number' : 'text';
      html += `
        <div class="input-group">
          <label>${label}</label>
          <input type="${inputType}" id="input-${key}" data-key="${key}" 
            placeholder="${prop.description || ''}"
            value="${prop.default || ''}">
        </div>
      `;
    }
  }

  toolInputs.innerHTML = html;
}

/**
 * Collect input values from the form
 */
function collectInputs() {
  const inputs = {};
  document.querySelectorAll('#tool-inputs [data-key]').forEach((el) => {
    const key = el.dataset.key;
    if (el.type === 'checkbox') {
      inputs[key] = el.checked;
    } else if (el.type === 'number') {
      inputs[key] = el.value ? parseFloat(el.value) : undefined;
    } else {
      inputs[key] = el.value || undefined;
    }
  });

  // Remove undefined values
  Object.keys(inputs).forEach((key) => {
    if (inputs[key] === undefined) delete inputs[key];
  });

  return inputs;
}

/**
 * Invoke the selected tool
 */
window.invokeTool = async function () {
  if (!selectedTool) return;

  const args = collectInputs();

  invokeBtn.disabled = true;
  invokeBtn.textContent = 'Executing...';

  try {
    console.log(`Invoking tool: ${selectedTool.name}`, args);
    const result = await client.callTool(selectedTool.name, args);
    showResult(result, false);
  } catch (error) {
    console.error('Tool execution failed:', error);
    showResult({ error: error.message }, true);
  } finally {
    invokeBtn.disabled = false;
    invokeBtn.textContent = 'Execute Tool';
  }
};

/**
 * Show the result panel
 */
function showResult(result, isError) {
  resultsPanel.classList.add('visible');
  resultsContent.classList.toggle('error', isError);

  const pre = resultsContent.querySelector('pre');
  pre.textContent = JSON.stringify(result, null, 2);
}

/**
 * Close the results panel
 */
window.closeResults = function () {
  resultsPanel.classList.remove('visible');
};

// =============================================================================
// Mode Switching
// =============================================================================

const modeManualBtn = document.getElementById('mode-manual');
const modeAgentBtn = document.getElementById('mode-agent');
const toolsSection = document.getElementById('tools-section');
const chatPanel = document.getElementById('chat-panel');
const chatHistory = document.getElementById('chat-history');
const chatInput = document.getElementById('chat-input');
const chatEmpty = document.getElementById('chat-empty');
const sendBtn = document.getElementById('send-btn');

/**
 * Switch between Manual and Agent modes
 */
window.setMode = function (mode) {
  currentMode = mode;

  // Update button states
  modeManualBtn.classList.toggle('active', mode === 'manual');
  modeAgentBtn.classList.toggle('active', mode === 'agent');

  // Show/hide panels
  if (mode === 'manual') {
    toolsSection.classList.remove('hidden');
    invocationPanel.style.display = selectedTool ? 'block' : 'none';
    chatPanel.classList.add('hidden');
  } else {
    toolsSection.classList.add('hidden');
    invocationPanel.style.display = 'none';
    chatPanel.classList.remove('hidden');
    chatInput.focus();
  }
};

// =============================================================================
// Agent Chat Functions
// =============================================================================

/**
 * Handle Enter key in chat input
 */
window.handleChatKeydown = function (event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
};

/**
 * Send a message to the agent
 */
window.sendMessage = async function () {
  const message = chatInput.value.trim();
  if (!message) return;

  if (!client.isConnected) {
    addChatMessage(
      'agent',
      '⚠️ Please connect to a WebMCP-enabled page first.',
    );
    return;
  }

  // Hide empty state
  chatEmpty.classList.add('hidden');

  // Add user message
  addChatMessage('user', message);
  chatInput.value = '';
  sendBtn.disabled = true;

  try {
    const tools = client.getTools();

    // Process with mock agent
    const agentResult = await mockAgent.processMessage(message, tools);

    // Show thinking
    if (agentResult.thinking) {
      addChatMessage('thinking', `💭 ${agentResult.thinking}`);
      await delay(500); // Simulate thinking time
    }

    // Execute tool calls
    for (const toolCall of agentResult.toolCalls) {
      // Check if tool exists
      const tool = tools.find((t) => t.name === toolCall.name);
      if (!tool) {
        addChatMessage('agent', `⚠️ Tool "${toolCall.name}" is not available.`);
        continue;
      }

      // Show tool call
      addToolCallMessage(toolCall.name, toolCall.arguments);
      await delay(300);

      // Execute tool
      try {
        const result = await client.callTool(toolCall.name, toolCall.arguments);
        addToolResultMessage(result);
        await delay(200);

        // Generate response based on result
        const response = mockAgent.generateFinalResponse(toolCall.name, result);
        addChatMessage('agent', response);
      } catch (error) {
        addToolResultMessage({ error: error.message });
        addChatMessage('agent', `❌ Tool execution failed: ${error.message}`);
      }
    }

    // If no tool calls, show direct response
    if (agentResult.toolCalls.length === 0 && agentResult.response) {
      addChatMessage('agent', agentResult.response);
    }
  } catch (error) {
    console.error('Agent error:', error);
    addChatMessage('agent', `❌ Error: ${error.message}`);
  } finally {
    sendBtn.disabled = false;
    chatInput.focus();
  }
};

/**
 * Add a message to chat history
 */
function addChatMessage(type, content) {
  const div = document.createElement('div');
  div.className = `chat-message ${type}`;
  div.innerHTML = `<div class="message-content">${formatMessage(content)}</div>`;
  chatHistory.appendChild(div);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

/**
 * Add a tool call message
 */
function addToolCallMessage(name, args) {
  const div = document.createElement('div');
  div.className = 'chat-message tool-call';
  div.innerHTML = `
    <div class="tool-name">🔧 Calling: ${name}</div>
    <div class="tool-args">${JSON.stringify(args, null, 2)}</div>
  `;
  chatHistory.appendChild(div);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

/**
 * Add a tool result message
 */
function addToolResultMessage(result) {
  const div = document.createElement('div');
  div.className = 'chat-message tool-result';
  const isError = result.error || result.isError;
  div.innerHTML = `
    <div class="result-label">${isError ? '❌' : '✅'} Result:</div>
    <pre>${JSON.stringify(result, null, 2)}</pre>
  `;
  chatHistory.appendChild(div);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

/**
 * Format message with basic markdown support
 */
function formatMessage(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

/**
 * Delay helper
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Auto-connect on load (optional)
// window.addEventListener('load', () => toggleConnection());

console.log('[WebMCP Agent] Ready');
