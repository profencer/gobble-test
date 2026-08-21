-- | Arithmetica - A collection of arithmetic functions
module Arithmetica
    ( add
    , subtract
    , multiply
    , divide
    , power
    , factorial
    , fibonacci
    , gcd'
    , lcm'
    , isPrime
    , primesUpTo
    , sumRange
    , productRange
    ) where

-- | Add two numbers
add :: Num a => a -> a -> a
add x y = x + y

-- | Subtract second number from first
subtract :: Num a => a -> a -> a
subtract x y = x - y

-- | Multiply two numbers
multiply :: Num a => a -> a -> a
multiply x y = x * y

-- | Divide first number by second (returns Maybe to handle division by zero)
divide :: Fractional a => a -> a -> Maybe a
divide _ 0 = Nothing
divide x y = Just (x / y)

-- | Raise first number to the power of second
power :: (Num a, Integral b) => a -> b -> a
power _ 0 = 1
power x n
    | n > 0 = x * power x (n - 1)
    | otherwise = error "Negative exponent not supported"
power _ _ = error "Negative exponent not supported"

-- | Calculate factorial of a non-negative integer
factorial :: (Eq a, Num a) => a -> a
factorial 0 = 1
factorial n
    | n < 0 = error "Factorial of negative number not defined"
    | otherwise = n * factorial (n - 1)

-- | Calculate the nth Fibonacci number (0-indexed)
fibonacci :: (Eq a, Num a, Num b) => a -> b
fibonacci 0 = 0
fibonacci 1 = 1
fibonacci n
    | n < 0 = error "Fibonacci of negative number not defined"
    | otherwise = fibonacci (n - 1) + fibonacci (n - 2)

-- | Calculate GCD using Euclidean algorithm
gcd' :: (Eq a, Num a, Ord a) => a -> a -> a
gcd' a 0 = abs a
gcd' a b = gcd' b (a `mod` b)

-- | Calculate LCM
lcm' :: (Eq a, Num a, Ord a) => a -> a -> a
lcm' _ 0 = 0
lcm' 0 _ = 0
lcm' a b = abs (a * b) `div` gcd' a b

-- | Check if a number is prime
isPrime :: (Integral a) => a -> Bool
isPrime n
    | n < 2 = False
    | n == 2 = True
    | even n = False
    | otherwise = null [x | x <- [3, 5..floorSqrtN], n `mod` x == 0]
  where
    floorSqrtN = floor (sqrt (fromIntegral n :: Double))

-- | Return all primes up to n
primesUpTo :: Integral a => a -> [a]
primesUpTo n = filter isPrime [2..n]

-- | Sum of numbers from 1 to n (Gauss's formula)
sumRange :: (Eq a, Num a) => a -> a
sumRange n = n * (n + 1) `div` 2

-- | Product of numbers from 1 to n (n!)
productRange :: (Eq a, Num a) => a -> a
productRange = factorial
