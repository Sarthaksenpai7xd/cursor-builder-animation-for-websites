/**
 * Day 02: Types, Coercion, and Equality Comparisons
 */

console.log('====================================================');
console.log(' Day 02: Types, Coercion & Equality Comparisons');
console.log('====================================================\n');

// 1. Primitive vs Reference Types
function testTypes() {
  console.log('--- 1. Primitive vs Reference Types ---');

  // Primitives are compared by value
  let a = 42;
  let b = 42;
  console.log('Primitive equality (42 === 42):', a === b);

  // References are compared by memory address
  let obj1 = { name: 'JavaScript' };
  let obj2 = { name: 'JavaScript' };
  console.log('Reference equality ({...} === {...}):', obj1 === obj2);
  console.log('Same reference (obj1 === obj1):', obj1 === obj1);

  // typeof quirks
  console.log('typeof 42:', typeof 42);
  console.log('typeof "hello":', typeof "hello");
  console.log('typeof true:', typeof true);
  console.log('typeof undefined:', typeof undefined);
  console.log('typeof Symbol():', typeof Symbol('id'));
  console.log('typeof 10n:', typeof 10n);
  console.log('typeof null (known JS quirk):', typeof null); // 'object'
  console.log('typeof function():', typeof function() {}); // 'function'
  console.log();
}

// 2. Implicit Coercion Rules
function testCoercion() {
  console.log('--- 2. Implicit Coercion ---');

  // String concatenation with '+'
  console.log('1 + "2" =', 1 + "2", '(type:', typeof (1 + "2") + ')');
  console.log('"5" + 3 + 2 =', "5" + 3 + 2);
  console.log('3 + 2 + "5" =', 3 + 2 + "5");

  // Arithmetic conversion with '-', '*', '/'
  console.log('"10" - 4 =', "10" - 4, '(type:', typeof ("10" - 4) + ')');
  console.log('"6" * "2" =', "6" * "2");
  console.log('"20" / 2 =', "20" / 2);

  // Unary plus operator
  console.log('+"42" =', +"42", '(type:', typeof (+"42") + ')');
  console.log('+true =', +true);
  console.log('+false =', +false);
  console.log('+null =', +null);
  console.log('+undefined =', +undefined); // NaN
  console.log();
}

// 3. Truthy vs Falsy
function testFalsyValues() {
  console.log('--- 3. Falsy Values ---');
  const falsyValues = [false, 0, -0, 0n, "", null, undefined, NaN];

  falsyValues.forEach(val => {
    console.log(`Boolean(${String(val)}) => ${Boolean(val)}`);
  });

  // Common gotcha: empty object and empty array are truthy
  console.log('Boolean({}) =>', Boolean({}));
  console.log('Boolean([]) =>', Boolean([]));
  console.log();
}

// 4. Equality: == vs === vs Object.is
function testEquality() {
  console.log('--- 4. Equality Comparisons ---');

  console.log('"5" == 5  :', "5" == 5);   // true (coerced)
  console.log('"5" === 5 :', "5" === 5);  // false (strict)
  console.log('null == undefined :', null == undefined); // true
  console.log('null === undefined:', null === undefined); // false
  console.log('0 == false :', 0 == false); // true
  console.log('"" == 0    :', "" == 0);    // true

  // NaN equality check
  console.log('NaN === NaN :', NaN === NaN); // false!
  console.log('Number.isNaN(NaN):', Number.isNaN(NaN)); // true
  console.log('Object.is(NaN, NaN):', Object.is(NaN, NaN)); // true

  // -0 vs +0
  console.log('+0 === -0:', +0 === -0); // true
  console.log('Object.is(+0, -0):', Object.is(+0, -0)); // false
  console.log();
}

testTypes();
testCoercion();
testFalsyValues();
testEquality();

console.log(' Day 02 completed successfully!\n');
