/**
 * Day 13: Fetch API & Modern HTTP Handling
 */

console.log('====================================================');
console.log(' Day 13: Fetch API & Modern HTTP Handling');
console.log('====================================================\n');

// 1. Safe Fetch Wrapper with Status Check
async function safeFetch(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  return response.json();
}

// 2. Fetch with Timeout using AbortController
async function fetchWithTimeout(url, options = {}, timeoutMs = 2000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    if (err.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  }
}

// 3. Retry Helper with Exponential Backoff
async function fetchWithRetry(url, options = {}, maxRetries = 3, baseDelayMs = 200) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await safeFetch(url, options);
    } catch (err) {
      attempt++;
      if (attempt >= maxRetries) throw err;
      const delay = baseDelayMs * Math.pow(2, attempt);
      console.log(`[Attempt ${attempt} failed] Retrying in ${delay}ms...`);
      await new Promise(res => setTimeout(res, delay));
    }
  }
}

async function runFetchTests() {
  console.log('--- 1. Testing Live Public API (JSONPlaceholder) ---');
  try {
    const todo = await safeFetch('https://jsonplaceholder.typicode.com/todos/1');
    console.log('Received response:', todo);
  } catch (err) {
    console.log('Handled API result:', err.message);
  }

  console.log('\n--- 2. Testing Abort Timeout ---');
  try {
    // Ultra short timeout to demonstrate AbortController
    await fetchWithTimeout('https://jsonplaceholder.typicode.com/todos/1', {}, 1);
  } catch (err) {
    console.log('Caught timeout error as expected:', err.message);
  }

  console.log('\n Day 13 completed successfully!\n');
}

runFetchTests();
