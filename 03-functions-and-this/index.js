/**
 * Day 03: Functions, Arrow Functions & Context (this)
 */

console.log('====================================================');
console.log(' Day 03: Functions, Arrow Functions & this Context');
console.log('====================================================\n');

// 1. Implicit Binding
function testImplicitBinding() {
  console.log('--- 1. Implicit Binding ---');
  const user = {
    name: 'Sarthak',
    greet() {
      return `Hello, my name is ${this.name}`;
    }
  };

  console.log(user.greet());

  // Losing implicit binding when extracting method reference
  const detachedGreet = user.greet;
  console.log('Detached greeting (this is lost):', detachedGreet());
  console.log();
}

// 2. Explicit Binding: call, apply, bind
function testExplicitBinding() {
  console.log('--- 2. Explicit Binding (call, apply, bind) ---');

  function introduce(greeting, punctuation) {
    return `${greeting}, I am ${this.name}, role: ${this.role}${punctuation}`;
  }

  const person = { name: 'Alex', role: 'Engineer' };

  // .call passes arguments individually
  const callResult = introduce.call(person, 'Greetings', '!');
  console.log('call()  :', callResult);

  // .apply passes arguments as an array
  const applyResult = introduce.apply(person, ['Welcome', '.']);
  console.log('apply() :', applyResult);

  // .bind creates a permanently bound function
  const boundIntroduce = introduce.bind(person, 'Hi');
  console.log('bind()  :', boundIntroduce('~'));
  console.log();
}

// 3. Arrow Functions and Lexical this
function testArrowFunctions() {
  console.log('--- 3. Arrow Functions & Lexical this ---');

  const timer = {
    seconds: 0,
    startWithRegularFunction() {
      // Regular function creates its own 'this' in setInterval/callbacks
      const self = this; // Old pre-ES6 pattern
      return function() {
        return self.seconds;
      };
    },
    startWithArrow() {
      // Arrow function lexically captures 'this' from startWithArrow
      return () => {
        this.seconds += 1;
        return this.seconds;
      };
    }
  };

  const getSec = timer.startWithArrow();
  console.log('Arrow increment 1:', getSec());
  console.log('Arrow increment 2:', getSec());
  console.log();
}

// 4. Constructor Functions and new Binding
function testNewBinding() {
  console.log('--- 4. new Binding ---');

  function Developer(name, tech) {
    // 1. A new object is created
    // 2. this is bound to that new object
    this.name = name;
    this.tech = tech;
    // 3. The new object is returned automatically
  }

  const dev = new Developer('Taylor', 'JavaScript');
  console.log('Created with new:', dev);
  console.log('instanceof Developer:', dev instanceof Developer);
  console.log();
}

testImplicitBinding();
testExplicitBinding();
testArrowFunctions();
testNewBinding();

console.log(' Day 03 completed successfully!\n');
