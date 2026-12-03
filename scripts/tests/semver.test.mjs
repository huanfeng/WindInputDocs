// 运行：node --test scripts/tests/semver.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareSemver, isPrerelease } from "../../src/lib/semver.ts";

test("预发布数字段按数值比", () => {
  assert.ok(compareSemver("0.136.0-beta.10", "0.136.0-beta.2") > 0);
});

test("正式版大于同号预发布", () => {
  assert.ok(compareSemver("0.136.0", "0.136.0-beta.9") > 0);
});

test("beta 大于上一个正式版", () => {
  assert.ok(compareSemver("0.136.0-beta.2", "0.135.9") > 0);
  assert.ok(compareSemver("0.136.0-beta.2", "0.135.0") > 0);
});

test("+build 忽略", () => {
  assert.equal(compareSemver("0.136.0+build5", "0.136.0"), 0);
});

test("同号 beta 不大于自身", () => {
  assert.equal(compareSemver("0.135.0-beta.1", "0.135.0-beta.1"), 0);
  assert.ok(compareSemver("0.135.0-beta.1", "0.135.0") < 0);
});

test("isPrerelease", () => {
  assert.ok(isPrerelease("0.136.0-beta.2"));
  assert.ok(!isPrerelease("0.136.0"));
  assert.ok(!isPrerelease("0.136.0+b-1"));
});
