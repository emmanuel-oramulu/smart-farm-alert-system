import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "./evaluate.js";

test("hot day",() => {
	const result=evaluate({ farmId: "ec85ad6e-d541-4f76-bfa4-5fe518a3d2e3",readAt: "2026-12-22T17:00:00.000Z",soil: 19.0,temp: 36.0 });
	assert.equal(result.message,"Soil dry and hot. Water this evening.");
});

test("20.5% and hot is still enough water",() => {
	const result=evaluate({ farmId: "ec85ad6e-d541-4f76-bfa4-5fe518a3d2e3",readAt: "2026-12-22T17:00:00.000Z",soil: 20.5,temp: 36 });
	assert.equal(result.message,"Your soil has enough water now. No need to water.");
});

test("dry and exactly 35 °C",() => {
	const result=evaluate({ farmId: "ec85ad6e-d541-4f76-bfa4-5fe518a3d2e3",readAt: "2026-12-22T17:00:00.000Z",soil: 19.0,temp: 35.0 });
	assert.equal(result.message,"Soil dry and hot. Water this evening.");
});