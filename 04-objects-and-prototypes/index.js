/**
 * Day 04: Objects, Prototypes, and Class Inheritance
 */

console.log('====================================================');
console.log(' Day 04: Objects, Prototypes & Class Inheritance');
console.log('====================================================\n');

// 1. Property Descriptors & Immutability
function testPropertyDescriptors() {
  console.log('--- 1. Property Descriptors & Freezing ---');

  const config = {};
  Object.defineProperty(config, 'apiKey', {
    value: 'secret-12345',
    writable: false,      // Cannot change value
    enumerable: true,     // Appears in Object.keys
    configurable: false   // Cannot delete or redefine
  });

  console.log('Defined property:', config.apiKey);

  const frozenObj = Object.freeze({ status: 'active', meta: { id: 1 } });
  try {
    frozenObj.status = 'inactive';
  } catch (err) {}
  console.log('Frozen object status unchanged:', frozenObj.status);

  // Object.freeze is shallow by default
  frozenObj.meta.id = 999;
  console.log('Nested property in shallow freeze was modified:', frozenObj.meta.id);
  console.log();
}

// 2. Prototypal Chain & Object.create
function testPrototypeChain() {
  console.log('--- 2. Prototype Chain ---');

  const animal = {
    isAlive: true,
    eat() {
      return `${this.name} is eating.`;
    }
  };

  // dog inherits from animal
  const dog = Object.create(animal);
  dog.name = 'Rover';
  dog.bark = function() {
    return 'Woof!';
  };

  console.log(dog.eat()); // inherited from animal
  console.log(dog.bark()); // own property
  console.log('dog.isAlive:', dog.isAlive);
  console.log('Prototype of dog === animal:', Object.getPrototypeOf(dog) === animal);
  console.log('dog hasOwnProperty("name"):', dog.hasOwnProperty('name'));
  console.log('dog hasOwnProperty("eat"):', dog.hasOwnProperty('eat'));
  console.log();
}

// 3. ES6 Classes and Inheritance
function testClasses() {
  console.log('--- 3. ES6 Classes & Inheritance ---');

  class Vehicle {
    #vinNumber; // Private field

    constructor(make, model, vin) {
      this.make = make;
      this.model = model;
      this.#vinNumber = vin;
    }

    getInfo() {
      return `${this.make} ${this.model}`;
    }

    getVin() {
      return this.#vinNumber;
    }

    static compare(v1, v2) {
      return v1.make === v2.make;
    }
  }

  class ElectricVehicle extends Vehicle {
    constructor(make, model, vin, batteryKwh) {
      super(make, model, vin);
      this.batteryKwh = batteryKwh;
    }

    getInfo() {
      return `${super.getInfo()} [Electric: ${this.batteryKwh}kWh]`;
    }
  }

  const ev = new ElectricVehicle('Tesla', 'Model 3', 'VIN-987654', 75);
  console.log(ev.getInfo());
  console.log('Private VIN accessed via method:', ev.getVin());
  console.log('instanceof Vehicle:', ev instanceof Vehicle);
  console.log('instanceof ElectricVehicle:', ev instanceof ElectricVehicle);
  console.log();
}

// 4. Deep Cloning with structuredClone
function testCloning() {
  console.log('--- 4. Deep Cloning ---');
  const original = {
    title: 'Root',
    nested: { count: 10 },
    tags: ['js', 'dev']
  };

  const shallow = { ...original };
  const deep = structuredClone(original);

  original.nested.count = 99;
  original.tags.push('web');

  console.log('Shallow copy affected by mutation:', shallow.nested.count, shallow.tags);
  console.log('Deep clone untouched:', deep.nested.count, deep.tags);
  console.log();
}

testPropertyDescriptors();
testPrototypeChain();
testClasses();
testCloning();

console.log(' Day 04 completed successfully!\n');
