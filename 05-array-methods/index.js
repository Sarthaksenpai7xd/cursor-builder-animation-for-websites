/**
 * Day 05: Array Methods and Functional Iteration
 */

console.log('====================================================');
console.log(' Day 05: Array Methods & Functional Iteration');
console.log('====================================================\n');

// 1. Built-in Methods Pipeline
function testArrayPipeline() {
  console.log('--- 1. Data Transformation Pipeline ---');

  const products = [
    { id: 1, name: 'Mechanical Keyboard', price: 120, category: 'Hardware', stock: 15 },
    { id: 2, name: 'USB-C Cable', price: 15, category: 'Accessories', stock: 50 },
    { id: 3, name: '27-inch 4K Monitor', price: 450, category: 'Hardware', stock: 0 },
    { id: 4, name: 'Ergonomic Mouse', price: 85, category: 'Hardware', stock: 22 },
    { id: 5, name: 'Laptop Stand', price: 40, category: 'Accessories', stock: 8 }
  ];

  // In-stock Hardware products with 10% discount applied, total value
  const discountedHardware = products
    .filter(p => p.category === 'Hardware' && p.stock > 0)
    .map(p => ({
      ...p,
      discountedPrice: p.price * 0.9,
      inventoryValue: p.stock * (p.price * 0.9)
    }));

  console.log('Discounted available hardware:', discountedHardware);

  const totalInventoryValue = discountedHardware.reduce((sum, item) => sum + item.inventoryValue, 0);
  console.log('Total inventory value: $' + totalInventoryValue.toFixed(2));
  console.log();
}

// 2. Custom Implementations (Polyfills)
function testCustomPolyfills() {
  console.log('--- 2. Custom Polyfill Implementations ---');

  // Custom Map
  function customMap(arr, fn) {
    const result = [];
    for (let i = 0; i < arr.length; i++) {
      result.push(fn(arr[i], i, arr));
    }
    return result;
  }

  // Custom Filter
  function customFilter(arr, predicate) {
    const result = [];
    for (let i = 0; i < arr.length; i++) {
      if (predicate(arr[i], i, arr)) {
        result.push(arr[i]);
      }
    }
    return result;
  }

  // Custom Reduce
  function customReduce(arr, reducer, initialValue) {
    let accumulator = initialValue !== undefined ? initialValue : arr[0];
    let startIndex = initialValue !== undefined ? 0 : 1;

    for (let i = startIndex; i < arr.length; i++) {
      accumulator = reducer(accumulator, arr[i], i, arr);
    }
    return accumulator;
  }

  const numbers = [1, 2, 3, 4, 5];

  const doubled = customMap(numbers, x => x * 2);
  console.log('customMap (doubled):', doubled);

  const evens = customFilter(numbers, x => x % 2 === 0);
  console.log('customFilter (evens):', evens);

  const sum = customReduce(numbers, (acc, cur) => acc + cur, 0);
  console.log('customReduce (sum):', sum);
  console.log();
}

// 3. flat and flatMap
function testFlatAndFlatMap() {
  console.log('--- 3. flat & flatMap ---');

  const nested = [1, [2, [3, [4]]]];
  console.log('flat(1):', nested.flat(1));
  console.log('flat(Infinity):', nested.flat(Infinity));

  const sentences = ['Hello world', 'JavaScript arrays are powerful'];
  const words = sentences.flatMap(s => s.split(' '));
  console.log('flatMap words:', words);
  console.log();
}

testArrayPipeline();
testCustomPolyfills();
testFlatAndFlatMap();

console.log(' Day 05 completed successfully!\n');
