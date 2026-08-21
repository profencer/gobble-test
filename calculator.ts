/**
 * Arithmetic Operations Utility Library
 */

export class Calculator {
  /**
   * Addition - adds two numbers
   */
  static add(a: number, b: number): number {
    return a + b;
  }

  /**
   * Subtraction - subtracts second number from first
   */
  static subtract(a: number, b: number): number {
    return a - b;
  }

  /**
   * Multiplication - multiplies two numbers
   */
  static multiply(a: number, b: number): number {
    return a * b;
  }

  /**
   * Division - divides first number by second
   * @throws Error if dividing by zero
   */
  static divide(a: number, b: number): number {
    if (b === 0) {
      throw new Error('Cannot divide by zero');
    }
    return a / b;
  }

  /**
   * Modulo - returns remainder of division
   */
  static modulo(a: number, b: number): number {
    if (b === 0) {
      throw new Error('Cannot perform modulo with zero');
    }
    return a % b;
  }

  /**
   * Power - raises base to exponent
   */
  static power(base: number, exponent: number): number {
    return Math.pow(base, exponent);
  }

  /**
   * Square root
   */
  static sqrt(a: number): number {
    if (a < 0) {
      throw new Error('Cannot calculate square root of negative number');
    }
    return Math.sqrt(a);
  }

  /**
   * Absolute value
   */
  static abs(a: number): number {
    return Math.abs(a);
  }

  /**
   * Floor - rounds down to nearest integer
   */
  static floor(a: number): number {
    return Math.floor(a);
  }

  /**
   * Ceiling - rounds up to nearest integer
   */
  static ceil(a: number): number {
    return Math.ceil(a);
  }

  /**
   * Round - rounds to nearest integer
   */
  static round(a: number): number {
    return Math.round(a);
  }

  /**
   * Maximum - returns largest of numbers
   */
  static max(...numbers: number[]): number {
    return Math.max(...numbers);
  }

  /**
   * Minimum - returns smallest of numbers
   */
  static min(...numbers: number[]): number {
    return Math.min(...numbers);
  }

  /**
   * Sum - returns sum of all numbers
   */
  static sum(...numbers: number[]): number {
    return numbers.reduce((acc, curr) => acc + curr, 0);
  }

  /**
   * Average - returns mean of numbers
   */
  static average(...numbers: number[]): number {
    if (numbers.length === 0) return 0;
    return this.sum(...numbers) / numbers.length;
  }

  /**
   * Factorial - returns product of all positive integers up to n
   */
  static factorial(n: number): number {
    if (n < 0) {
      throw new Error('Factorial is not defined for negative numbers');
    }
    if (n === 0 || n === 1) return 1;
    let result = 1;
    for (let i = 2; i <= n; i++) {
      result *= i;
    }
    return result;
  }

  /**
   * GCD - Greatest Common Divisor using Euclidean algorithm
   */
  static gcd(a: number, b: number): number {
    a = Math.abs(Math.floor(a));
    b = Math.abs(Math.floor(b));
    while (b !== 0) {
      const temp = b;
      b = a % b;
      a = temp;
    }
    return a;
  }

  /**
   * LCM - Least Common Multiple
   */
  static lcm(a: number, b: number): number {
    return Math.abs(a * b) / this.gcd(a, b);
  }
}

// Standalone functions for convenience
export const add = (a: number, b: number): number => a + b;
export const subtract = (a: number, b: number): number => a - b;
export const multiply = (a: number, b: number): number => a * b;
export const divide = (a: number, b: number): number => {
  if (b === 0) throw new Error('Cannot divide by zero');
  return a / b;
};
export const modulo = (a: number, b: number): number => a % b;
export const power = (base: number, exp: number): number => Math.pow(base, exp);
export const sqrt = (a: number): number => Math.sqrt(a);
export const abs = (a: number): number => Math.abs(a);

// Demo usage
if (require.main === module) {
  console.log('=== Calculator Demo ===');
  console.log(`Add: 10 + 5 = ${Calculator.add(10, 5)}`);
  console.log(`Subtract: 10 - 5 = ${Calculator.subtract(10, 5)}`);
  console.log(`Multiply: 10 * 5 = ${Calculator.multiply(10, 5)}`);
  console.log(`Divide: 10 / 5 = ${Calculator.divide(10, 5)}`);
  console.log(`Modulo: 10 % 3 = ${Calculator.modulo(10, 3)}`);
  console.log(`Power: 2^8 = ${Calculator.power(2, 8)}`);
  console.log(`Factorial: 5! = ${Calculator.factorial(5)}`);
  console.log(`GCD: gcd(48, 18) = ${Calculator.gcd(48, 18)}`);
  console.log(`LCM: lcm(4, 6) = ${Calculator.lcm(4, 6)}`);
  console.log(`Sum: 1+2+3+4+5 = ${Calculator.sum(1, 2, 3, 4, 5)}`);
  console.log(`Average: avg(10, 20, 30) = ${Calculator.average(10, 20, 30)}`);
}
