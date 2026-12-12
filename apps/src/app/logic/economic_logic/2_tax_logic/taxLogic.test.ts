import assert from "node:assert/strict";
import test from "node:test";
import { formatCurrency } from "./taxLogic.ts";

test("currency formatting follows the supplied locale", () => {
  assert.equal(formatCurrency(1234.5, "en-US"), "1,234.5 NEO");
  assert.equal(formatCurrency(1234.5, "de-DE"), "1.234,5 NEO");
});
