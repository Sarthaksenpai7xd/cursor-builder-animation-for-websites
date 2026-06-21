/**
 * Day 01: Scope, Hoisting, and Variable Declarations
 */

console.log('====================================================');
console.log(' Day 01: Scope, Hoisting & Variable Declarations');
console.log('====================================================\n');

// 1. var vs let vs const: Block Scope
function testBlockScope() {
  console.log('--- 1. Block Scoping ---');
  if (true) {
    var functionScoped = 'I leak outside blocks';
    let blockScopedLet = 'I stay inside block';
    const blockScopedConst = 'I also stay inside block';
  }

  console.log('var outside block:', functionScoped);
  try {
    console.log(blockScopedLet);
  } catch (err) {
    console.log('let outside block:', err.name + ': ' + err.message);
  }
  console.log();
}

// 2. Hoisting and Temporal Dead Zone (TDZ)
function testHoisting() {
  console.log('--- 2. Hoisting & TDZ ---');

  // var is hoisted and initialized to undefined
  console.log('var before declaration:', hoistedVar);
  var hoistedVar = 'Defined now';
  console.log('var after declaration:', hoistedVar);

  // let is hoisted into TDZ (uninitialized)
  try {
    // console.log(tdzLet); // Throws ReferenceError
  } catch (err) {
    console.log('let in TDZ:', err.message);
  }
  let tdzLet = 'Let initialized';
  console.log('let after initialization:', tdzLet);
  console.log();
}

// 3. Function Declaration vs Function Expression Hoisting
function testFunctionHoisting() {
  console.log('--- 3. Function Hoisting ---');

  // Function declaration can be called before its definition
  console.log('Calling declaredFunction before definition:', declaredFunction());

  function declaredFunction() {
    return 'Hello from hoisted function declaration!';
  }

  // Function expression: the variable is hoisted, not the function assignment
  try {
    expressionFunction();
  } catch (err) {
    console.log('Calling var function expression before assignment:', err.message);
  }

  var expressionFunction = function() {
    return 'Function expression body';
  };
  console.log('Calling function expression after assignment:', expressionFunction());
  console.log();
}

// 4. Lexical Scope and Scope Chain
function testScopeChain() {
  console.log('--- 4. Lexical Scope Chain ---');
  const globalVar = 'global';

  function outer() {
    const outerVar = 'outer';

    function inner() {
      const innerVar = 'inner';
      return `${globalVar} -> ${outerVar} -> ${innerVar}`;
    }

    return inner();
  }

  console.log('Resolved scope chain:', outer());
  console.log();
}

testBlockScope();
testHoisting();
testFunctionHoisting();
testScopeChain();

console.log(' Day 01 completed successfully!\n');
