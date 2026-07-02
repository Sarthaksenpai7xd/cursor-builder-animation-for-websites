/**
 * Day 12: DOM Events, Bubbling, and Delegation Architecture
 */

console.log('====================================================');
console.log(' Day 12: DOM Events & Delegation Architecture');
console.log('====================================================\n');

// Standalone virtual DOM element simulation
class VirtualNode {
  constructor(tag, id = '', className = '') {
    this.tag = tag;
    this.id = id;
    this.className = className;
    this.parent = null;
    this.children = [];
    this.listeners = { capture: {}, bubble: {} };
  }

  appendChild(child) {
    child.parent = this;
    this.children.push(child);
  }

  addEventListener(type, handler, options = false) {
    const isCapture = typeof options === 'boolean' ? options : !!options.capture;
    const phase = isCapture ? 'capture' : 'bubble';
    if (!this.listeners[phase][type]) {
      this.listeners[phase][type] = [];
    }
    this.listeners[phase][type].push(handler);
  }

  dispatchEvent(event) {
    // 1. Build propagation path from root to this node
    const path = [];
    let current = this;
    while (current) {
      path.unshift(current);
      current = current.parent;
    }

    event.target = this;
    event.stopped = false;

    // 2. Capturing phase (root -> parent of target)
    for (let i = 0; i < path.length - 1; i++) {
      if (event.stopped) break;
      const node = path[i];
      const handlers = node.listeners.capture[event.type] || [];
      handlers.forEach(fn => fn(event));
    }

    // 3. Target phase
    if (!event.stopped) {
      const handlers = this.listeners.bubble[event.type] || [];
      handlers.forEach(fn => fn(event));
    }

    // 4. Bubbling phase (parent of target -> root)
    for (let i = path.length - 2; i >= 0; i--) {
      if (event.stopped) break;
      const node = path[i];
      const handlers = node.listeners.bubble[event.type] || [];
      handlers.forEach(fn => fn(event));
    }
  }
}

// 1. Test Event Bubbling
function testBubbling() {
  console.log('--- 1. Event Bubbling Demonstration ---');
  const app = new VirtualNode('div', 'app');
  const card = new VirtualNode('div', 'card');
  const button = new VirtualNode('button', 'submit-btn');

  app.appendChild(card);
  card.appendChild(button);

  app.addEventListener('click', () => console.log(' [app] bubble handler fired'));
  card.addEventListener('click', () => console.log(' [card] bubble handler fired'));
  button.addEventListener('click', () => console.log(' [button] target handler fired'));

  console.log('Dispatching click event on button:');
  button.dispatchEvent({ type: 'click' });
  console.log();
}

// 2. Test Event Delegation
function testDelegation() {
  console.log('--- 2. Event Delegation Pattern ---');

  const list = new VirtualNode('ul', 'todo-list');
  const item1 = new VirtualNode('li', 'item-1', 'todo-item');
  const item2 = new VirtualNode('li', 'item-2', 'todo-item');

  list.appendChild(item1);
  list.appendChild(item2);

  // Single event listener on parent <ul> handles all child <li> clicks!
  list.addEventListener('click', (event) => {
    console.log(` Delegated click caught on list for item ID: ${event.target.id}`);
  });

  console.log('Clicking item 1:');
  item1.dispatchEvent({ type: 'click' });

  console.log('Clicking item 2:');
  item2.dispatchEvent({ type: 'click' });
  console.log();
}

testBubbling();
testDelegation();

console.log(' Day 12 completed successfully!\n');
