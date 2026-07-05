/**
 * Lightweight Reactive State Store Implementation
 */

export function createStore(reducer, preloadedState, middlewares = []) {
  let state = preloadedState;
  const listeners = new Set();

  function getState() {
    return state;
  }

  function subscribe(listener) {
    listeners.add(listener);
    // Return unsubscribe function
    return () => {
      listeners.delete(listener);
    };
  }

  function rawDispatch(action) {
    if (!action || typeof action.type !== 'string') {
      throw new Error('Actions must have a string type property');
    }
    state = reducer(state, action);
    listeners.forEach(fn => fn(state));
    return action;
  }

  // Compose middlewares
  let dispatch = rawDispatch;
  const middlewareAPI = {
    getState,
    dispatch: (action) => dispatch(action)
  };

  const chain = middlewares.map(mw => mw(middlewareAPI));
  dispatch = chain.reduceRight((next, mw) => mw(next), rawDispatch);

  return {
    getState,
    dispatch,
    subscribe
  };
}

// Middleware 1: Action Logger
export const loggerMiddleware = store => next => action => {
  console.log('[Dispatching Action]:', action.type, action.payload || '');
  const result = next(action);
  console.log('[New State]:', JSON.stringify(store.getState()));
  return result;
};

// Middleware 2: Thunk Middleware for Asynchronous Actions
export const thunkMiddleware = store => next => action => {
  if (typeof action === 'function') {
    return action(store.dispatch, store.getState);
  }
  return next(action);
};
