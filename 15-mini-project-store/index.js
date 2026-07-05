/**
 * Day 15 Mini-Project: Reactive State Store Application
 */
import { createStore, loggerMiddleware, thunkMiddleware } from './store.js';

console.log('====================================================');
console.log(' Day 15 Mini-Project: Reactive State Store');
console.log('====================================================\n');

// 1. Initial State
const initialState = {
  counter: 0,
  todos: []
};

// 2. Pure Reducer Function
function rootReducer(state = initialState, action) {
  switch (action.type) {
    case 'counter/increment':
      return { ...state, counter: state.counter + 1 };
    case 'counter/decrement':
      return { ...state, counter: state.counter - 1 };
    case 'todos/add':
      return {
        ...state,
        todos: [...state.todos, { id: Date.now(), text: action.payload, done: false }]
      };
    case 'todos/toggle':
      return {
        ...state,
        todos: state.todos.map(t =>
          t.id === action.payload ? { ...t, done: !t.done } : t
        )
      };
    default:
      return state;
  }
}

// 3. Action Creators
const increment = () => ({ type: 'counter/increment' });
const addTodo = (text) => ({ type: 'todos/add', payload: text });

// Async Thunk Action Creator
const fetchAndAddRemoteTodo = () => {
  return async (dispatch) => {
    console.log('[Thunk] Simulating async API call...');
    await new Promise(r => setTimeout(r, 200));
    dispatch(addTodo('Practice JavaScript daily'));
  };
};

// 4. Initialize Store with Middlewares
const store = createStore(rootReducer, initialState, [thunkMiddleware, loggerMiddleware]);

// 5. Subscribe to State Updates
const unsubscribe = store.subscribe((newState) => {
  console.log(`--> [UI Subscriber] Total todos: ${newState.todos.length}, Counter: ${newState.counter}`);
});

// 6. Test Dispatches
console.log('--- Executing Actions ---');
store.dispatch(increment());
store.dispatch(addTodo('Master closures'));

// Execute Async Action
store.dispatch(fetchAndAddRemoteTodo()).then(() => {
  console.log('\nUnsubscribing listener...');
  unsubscribe();
  store.dispatch(increment()); // Listener won't be called

  console.log('\n Final Store State:', store.getState());
  console.log('\n Day 15 completed successfully! All 15 curriculum modules ready!\n');
});
