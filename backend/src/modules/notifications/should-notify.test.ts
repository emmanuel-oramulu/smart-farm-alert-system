import { test } from "node:test";
import assert from "node:assert/strict";
import shouldNotify from "./should-notify.js";

test("notifies when soil first turns dry",() => {
	assert.equal(shouldNotify("ok","warning"),true);
	assert.equal(shouldNotify("ok","critical"),true);
	assert.equal(shouldNotify(undefined,"warning"),true);
});

test("notifies when things get worse or recover",() => {
	assert.equal(shouldNotify("warning","critical"),true);
	assert.equal(shouldNotify("warning","ok"),true);
	assert.equal(shouldNotify("critical","ok"),true);
});

test("stays quiet otherwise",() => {
	assert.equal(shouldNotify("critical","warning"),false);
	assert.equal(shouldNotify(undefined,"ok"),false);
	assert.equal(shouldNotify("warning","warning"),false);
});