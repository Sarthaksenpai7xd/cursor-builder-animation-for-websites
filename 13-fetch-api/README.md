# Day 13: Fetch API & Modern HTTP Handling

## Key Concepts
- **Modern `fetch` API**:
  - Native global `fetch` in modern JavaScript and Node.js.
  - Returns a Promise resolving to a `Response` object.
- **HTTP Status & Error Semantics**:
  - `fetch` does **not** reject on HTTP error codes (like `404` or `500`).
  - You must explicitly check `response.ok` (`status` in the 200-299 range).
- **Request Cancellation**:
  - Using `AbortController` and `signal` to cancel stale requests or enforce client-side timeouts.
- **Retry Logic with Exponential Backoff**:
  - Automatically retrying failed transient requests.

## Running the Code
```bash
node 13-fetch-api/index.js
```
