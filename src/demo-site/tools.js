/**
 * Demo Website Tools - Example tools registered via WebMCP
 *
 * These tools demonstrate various capabilities that a website can
 * expose to AI agents through navigator.modelContext.
 */

// Import the polyfill
import '../polyfill/navigator-model-context.js';

let toolsRegistered = false;

// Wait for DOM to be ready
document.addEventListener('DOMContentLoaded', () => {
  registerTools();
});

// If DOM is already ready
if (document.readyState !== 'loading') {
  registerTools();
}

function registerTools() {
  if (toolsRegistered) return;
  toolsRegistered = true;

  // Tool 1: Calculator
  navigator.modelContext.registerTool({
    name: 'calculator',
    description:
      'Perform mathematical calculations. Supports basic operations (+, -, *, /, ^, %) and parentheses.',
    inputSchema: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description:
            'Mathematical expression to evaluate, e.g., "2 + 2 * 3" or "(10 + 5) / 3"',
        },
      },
      required: ['expression'],
    },
    handler: async ({ expression }) => {
      // Simple safe math evaluator (no eval!)
      const result = safeEvaluate(expression);
      return {
        expression,
        result,
        formatted: `${expression} = ${result}`,
      };
    },
  });

  // Tool 2: Text Transform
  navigator.modelContext.registerTool({
    name: 'text_transform',
    description:
      'Transform text with various operations: uppercase, lowercase, reverse, or word count.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The text to transform',
        },
        operation: {
          type: 'string',
          enum: ['uppercase', 'lowercase', 'reverse', 'wordcount'],
          description: 'The transformation operation to apply',
        },
      },
      required: ['text', 'operation'],
    },
    handler: async ({ text, operation }) => {
      let result;
      switch (operation) {
        case 'uppercase':
          result = text.toUpperCase();
          break;
        case 'lowercase':
          result = text.toLowerCase();
          break;
        case 'reverse':
          result = text.split('').reverse().join('');
          break;
        case 'wordcount':
          const words = text
            .trim()
            .split(/\s+/)
            .filter((w) => w.length > 0);
          result = {
            wordCount: words.length,
            characterCount: text.length,
            characterCountNoSpaces: text.replace(/\s/g, '').length,
          };
          break;
        default:
          throw new Error(`Unknown operation: ${operation}`);
      }
      return { original: text, operation, result };
    },
  });

  // Tool 3: Get Page Info
  navigator.modelContext.registerTool({
    name: 'get_page_info',
    description:
      'Get information about the current web page including URL, title, and content summary.',
    inputSchema: {
      type: 'object',
      properties: {
        includeContent: {
          type: 'boolean',
          description: 'Whether to include a summary of the page content',
          default: false,
        },
      },
    },
    handler: async ({ includeContent = false }) => {
      const info = {
        url: window.location.href,
        title: document.title,
        timestamp: new Date().toISOString(),
      };

      if (includeContent) {
        // Get text content summary
        const text = document.body.innerText;
        const words = text.trim().split(/\s+/);
        info.contentSummary = {
          totalWords: words.length,
          preview: words.slice(0, 50).join(' ') + '...',
        };
      }

      return info;
    },
  });

  // Tool 4: Create Todo (demonstrates page manipulation)
  navigator.modelContext.registerTool({
    name: 'create_todo',
    description:
      'Create a todo item that appears on the page. Demonstrates agent interaction with the live DOM.',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'The todo item text',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Priority level of the todo',
          default: 'medium',
        },
      },
      required: ['title'],
    },
    handler: async ({ title, priority = 'medium' }) => {
      const todoList = document.getElementById('todo-list');

      // Clear the "no todos" message if present
      if (todoList.querySelector('em')) {
        todoList.innerHTML = '';
      }

      // Create todo element
      const todo = document.createElement('div');
      todo.style.cssText = `
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px;
        background: white;
        border-radius: 6px;
        margin-bottom: 8px;
        border-left: 4px solid ${priority === 'high' ? '#ef4444' : priority === 'medium' ? '#f59e0b' : '#10b981'};
      `;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.onchange = () => {
        todo.style.opacity = checkbox.checked ? '0.5' : '1';
        todo.style.textDecoration = checkbox.checked ? 'line-through' : 'none';
      };

      const text = document.createElement('span');
      text.textContent = title;
      text.style.flex = '1';

      const badge = document.createElement('span');
      badge.textContent = priority;
      badge.style.cssText = `
        font-size: 0.75em;
        padding: 2px 8px;
        border-radius: 10px;
        background: ${priority === 'high' ? '#fef2f2' : priority === 'medium' ? '#fffbeb' : '#f0fdf4'};
        color: ${priority === 'high' ? '#dc2626' : priority === 'medium' ? '#d97706' : '#16a34a'};
      `;

      todo.appendChild(checkbox);
      todo.appendChild(text);
      todo.appendChild(badge);
      todoList.appendChild(todo);

      return {
        success: true,
        message: `Created todo: "${title}" with ${priority} priority`,
        todoCount: todoList.querySelectorAll('div').length,
      };
    },
  });

  // Set custom consent handler with nicer UI
  navigator.modelContext.setConsentHandler(async (toolName, args) => {
    return new Promise((resolve) => {
      // Create overlay
      const overlay = document.createElement('div');
      overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
      `;

      // Create dialog
      const dialog = document.createElement('div');
      dialog.style.cssText = `
        background: white;
        border-radius: 12px;
        padding: 24px;
        max-width: 450px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      `;
      dialog.innerHTML = `
        <h3 style="margin: 0 0 15px 0; color: #667eea;">🤖 Agent Tool Request</h3>
        <p style="margin: 0 0 10px 0;">An AI agent wants to execute:</p>
        <div style="background: #f8fafc; padding: 12px; border-radius: 8px; margin-bottom: 15px;">
          <strong style="color: #667eea; font-family: monospace;">${toolName}</strong>
          <pre style="margin: 10px 0 0 0; font-size: 0.85em; overflow-x: auto;">${JSON.stringify(args, null, 2)}</pre>
        </div>
        <p style="color: #64748b; font-size: 0.9em; margin-bottom: 20px;">Do you want to allow this action?</p>
        <div style="display: flex; gap: 10px; justify-content: flex-end;">
          <button id="consent-deny" style="padding: 10px 20px; border: none; background: red; border-radius: 6px; cursor: pointer;">Deny</button>
          <button id="consent-allow" style="padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 6px; cursor: pointer;">Allow</button>
        </div>
      `;

      overlay.appendChild(dialog);
      document.body.appendChild(overlay);

      dialog.querySelector('#consent-allow').onclick = () => {
        document.body.removeChild(overlay);
        resolve(true);
      };

      dialog.querySelector('#consent-deny').onclick = () => {
        document.body.removeChild(overlay);
        resolve(false);
      };
    });
  });

  console.log('[Demo Site] All tools registered!');
}

/**
 * Safe math expression evaluator (no eval)
 */
function safeEvaluate(expression) {
  // Remove whitespace
  const expr = expression.replace(/\s+/g, '');

  // Validate: only allow numbers, operators, parentheses, and decimal points
  if (!/^[\d+\-*/%^().]+$/.test(expr)) {
    throw new Error('Invalid characters in expression');
  }

  // Simple recursive descent parser
  let pos = 0;

  function parseExpression() {
    let left = parseTerm();
    while (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseFactor();
    while (
      pos < expr.length &&
      (expr[pos] === '*' || expr[pos] === '/' || expr[pos] === '%')
    ) {
      const op = expr[pos++];
      const right = parseFactor();
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  }

  function parseFactor() {
    let base = parsePrimary();
    while (pos < expr.length && expr[pos] === '^') {
      pos++;
      const exp = parsePrimary();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parsePrimary() {
    // Handle negative numbers
    if (expr[pos] === '-') {
      pos++;
      return -parsePrimary();
    }

    // Handle parentheses
    if (expr[pos] === '(') {
      pos++;
      const result = parseExpression();
      if (expr[pos] !== ')') throw new Error('Missing closing parenthesis');
      pos++;
      return result;
    }

    // Parse number
    let numStr = '';
    while (pos < expr.length && /[\d.]/.test(expr[pos])) {
      numStr += expr[pos++];
    }
    if (!numStr) throw new Error('Expected number at position ' + pos);
    return parseFloat(numStr);
  }

  const result = parseExpression();
  if (pos < expr.length) {
    throw new Error('Unexpected character at position ' + pos);
  }
  return result;
}
