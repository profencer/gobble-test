-- | Test suite for Arithmetica module
module Main where

import Test.Hspec
import Arithmetica

main :: IO ()
main = hspec $ do
    describe "Arithmetica.add" $ do
        it "adds two positive numbers" $ add 2 3 `shouldBe` 5
        it "adds negative numbers" $ add (-1) (-1) `shouldBe` (-2)
        it "adds positive and negative" $ add 5 (-3) `shouldBe` 2
        it "adds zero" $ add 0 5 `shouldBe` 5

    describe "Arithmetica.subtract" $ do
        it "subtracts positive numbers" $ subtract 5 3 `shouldBe` 2
        it "subtracts resulting in negative" $ subtract 2 5 `shouldBe` (-3)
        it "subtracts zero" $ subtract 5 0 `shouldBe` 5

    describe "Arithmetica.multiply" $ do
        it "multiplies positive numbers" $ multiply 3 4 `shouldBe` 12
        it "multiplies by zero" $ multiply 5 0 `shouldBe` 0
        it "multiplies negative numbers" $ multiply (-2) (-3) `shouldBe` 6
        it "multiplies with negative" $ multiply (-2) 3 `shouldBe` (-6)

    describe "Arithmetica.divide" $ do
        it "divides positive numbers" $ divide 10 2 `shouldBe` Just 5.0
        it "divides resulting in decimal" $ divide 7 2 `shouldBe` Just 3.5
        it "returns Nothing for division by zero" $ divide 5 0 `shouldBe` Nothing
        it "divides negative numbers" $ divide (-10) 2 `shouldBe` Just (-5.0)

    describe "Arithmetica.power" $ do
        it "raises to power 0" $ power 5 0 `shouldBe` 1
        it "raises to power 1" $ power 5 1 `shouldBe` 5
        it "raises to power 2" $ power 3 2 `shouldBe` 9
        it "raises to power 3" $ power 2 3 `shouldBe` 8
        it "handles large exponents" $ power 2 10 `shouldBe` 1024

    describe "Arithmetica.factorial" $ do
        it "factorial of 0 is 1" $ factorial 0 `shouldBe` 1
        it "factorial of 1 is 1" $ factorial 1 `shouldBe` 1
        it "factorial of 5 is 120" $ factorial 5 `shouldBe` 120
        it "factorial of 7 is 5040" $ factorial 7 `shouldBe` 5040

    describe "Arithmetica.fibonacci" $ do
        it "fibonacci 0 is 0" $ fibonacci 0 `shouldBe` (0 :: Int)
        it "fibonacci 1 is 1" $ fibonacci 1 `shouldBe` (1 :: Int)
        it "fibonacci 2 is 1" $ fibonacci 2 `shouldBe` (1 :: Int)
        it "fibonacci 3 is 2" $ fibonacci 3 `shouldBe` (2 :: Int)
        it "fibonacci 10 is 55" $ fibonacci 10 `shouldBe` (55 :: Int)

    describe "Arithmetica.gcd'" $ do
        it "gcd of 12 and 8 is 4" $ gcd' 12 8 `shouldBe` 4
        it "gcd of 54 and 24 is 6" $ gcd' 54 24 `shouldBe` 6
        it "gcd of coprime numbers is 1" $ gcd' 7 13 `shouldBe` 1
        it "gcd with zero" $ gcd' 5 0 `shouldBe` 5

    describe "Arithmetica.lcm'" $ do
        it "lcm of 4 and 6 is 12" $ lcm' 4 6 `shouldBe` 12
        it "lcm of 5 and 7 is 35" $ lcm' 5 7 `shouldBe` 35
        it "lcm with zero is 0" $ lcm' 5 0 `shouldBe` 0
        it "lcm of same numbers" $ lcm' 8 8 `shouldBe` 8

    describe "Arithmetica.isPrime" $ do
        it "2 is prime" $ isPrime 2 `shouldBe` True
        it "3 is prime" $ isPrime 3 `shouldBe` True
        it "4 is not prime" $ isPrime 4 `shouldBe` False
        it "17 is prime" $ isPrime 17 `shouldBe` True
        it "1 is not prime" $ isPrime 1 `shouldBe` False
        it "0 is not prime" $ isPrime 0 `shouldBe` False
        it "negative numbers are not prime" $ isPrime (-5) `shouldBe` False

    describe "Arithmetica.primesUpTo" $ do
        it "primes up to 10" $ primesUpTo 10 `shouldBe` [2, 3, 5, 7]
        it "primes up to 2" $ primesUpTo 2 `shouldBe` [2]
        it "primes up to 1" $ primesUpTo 1 `shouldBe` []

    describe "Arithmetica.sumRange" $ do
        it "sum 1 to 5 is 15" $ sumRange 5 `shouldBe` 15
        it "sum 1 to 10 is 55" $ sumRange 10 `shouldBe` 55
        it "sum 1 to 1 is 1" $ sumRange 1 `shouldBe` 1
        it "sum 1 to 0 is 0" $ sumRange 0 `shouldBe` 0

    describe "Arithmetica.productRange" $ do
        it "product 1 to 5 is 120" $ productRange 5 `shouldBe` 120
        it "product 1 to 1 is 1" $ productRange 1 `shouldBe` 1
        it "product 1 to 0 is 1" $ productRange 0 `shouldBe` 1
