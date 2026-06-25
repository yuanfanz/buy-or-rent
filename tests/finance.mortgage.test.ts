import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateMonthlyMortgagePayment,
  generateAmortizationSchedule,
  calculateAllScenarios,
} from "../src/lib/finance/calculations";
import type { AppSettings, BuyInputs, RentInputs } from "../src/contexts/AppContext";

function assertClose(actual: number, expected: number, epsilon = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be close to ${expected} (±${epsilon})`,
  );
}

test("calculateMonthlyMortgagePayment handles 0% interest as straight-line repayment", () => {
  // With no interest a $360k loan over 30 years pays back $1k principal each month.
  assertClose(calculateMonthlyMortgagePayment(360000, 0, 30), 1000);

  // The PMT formula divides by zero at 0%; the special case must produce a finite value.
  assert.ok(Number.isFinite(calculateMonthlyMortgagePayment(1125000, 0, 30)));
});

test("calculateMonthlyMortgagePayment matches PMT formula for typical inputs", () => {
  // Reference: 30-year fixed, 6% APR, $300,000 principal -> $1,798.65 monthly payment.
  assertClose(calculateMonthlyMortgagePayment(300000, 6, 30), 1798.6515792644425, 1e-4);
});

test("calculateMonthlyMortgagePayment is zero for non-positive loans or terms", () => {
  assert.equal(calculateMonthlyMortgagePayment(0, 5, 30), 0);
  assert.equal(calculateMonthlyMortgagePayment(-1000, 5, 30), 0);
  assert.equal(calculateMonthlyMortgagePayment(300000, 5, 0), 0);
});

test("amortization schedule fully pays off a 0% mortgage by the end of the term", () => {
  const principal = 1125000;
  const term = 30;
  const schedule = generateAmortizationSchedule(principal, 0, term, term);

  // Each year should pay 1/30th of the principal and zero interest.
  const annualPrincipal = principal / term;
  for (const year of schedule) {
    assertClose(year.annualInterestPaid, 0);
    assertClose(year.annualPrincipalPaid, annualPrincipal);
  }

  // Final remaining balance must be zero.
  assertClose(schedule[schedule.length - 1].remainingBalance, 0);
});

test("amortization schedule pads remaining years with zero payments after early payoff", () => {
  // 5-year loan but projection runs 10 years - last 5 should be all zeros.
  const schedule = generateAmortizationSchedule(120000, 5, 5, 10);

  assert.equal(schedule.length, 10);
  for (let i = 5; i < 10; i++) {
    assert.equal(schedule[i].annualInterestPaid, 0);
    assert.equal(schedule[i].annualPrincipalPaid, 0);
    assert.equal(schedule[i].remainingBalance, 0);
  }
});

test("calculateAllScenarios produces meaningful mortgage payments at 0% interest", () => {
  const buyInputs: BuyInputs = {
    propertyPrice: 1500000,
    downPaymentPercentage: 25,
    mortgageInterestRateAnnual: 0,
    mortgageTermYears: 30,
    homeAppreciationCagr: 3.5,
    closingCostsPercentageBuy: 2,
    sellingCostsPercentageSell: 5,
    propertyTaxRateAnnual: 1.1,
    insuranceAndMaintenanceRateAnnual: 1.0,
    hoaFeeAnnual: 0,
    marginalTaxRate: 24,
    mortgageInterestDeduction: true,
    longTermCapitalGainsTaxRateProperty: 15,
    taxFreeCapitalGainAmount: 500000,
    filingStatus: "Married",
  };

  const rentInputs: RentInputs = {
    currentMonthlyRentAmount: 5000,
    rentGrowthRateAnnual: 3.5,
    sameAsHomeAppreciation: true,
    selectedInvestmentOption: "SPY",
    customInvestmentReturn: 10,
    longTermCapitalGainsTaxRateInvestment: 15,
  };

  const appSettings: AppSettings = {
    currentLanguage: "en",
    projectionYears: 30,
    showCashOut: false,
    showYearlyMode: false,
  };

  const results = calculateAllScenarios(buyInputs, rentInputs, appSettings);

  // Loan amount = 1,125,000, term = 30 years -> $37,500 / year for 30 years.
  const expectedAnnualPayment = 1125000 / 30;
  assertClose(results.yearlyResults[0].buy.mortgagePayment, expectedAnnualPayment);

  // The mortgage must be fully paid off at the end of the term.
  const lastYear = results.yearlyResults[29];
  assertClose(lastYear.buy.remainingMortgageBalance, 0);
});
