import assert from "node:assert/strict";
import test from "node:test";
import { classifyClick, isExcludedPath, isProductionHost } from "../ga";

test("only the production domain may report", () => {
  assert.deepEqual(["cuongdesign.net", "www.cuongdesign.net"].map(isProductionHost), [true, true]);
  for (const host of ["localhost", "127.0.0.1", "203.0.113.10", "staging.cuongdesign.net", "kd.cuongdesign.net"]) {
    assert.equal(isProductionHost(host), false, host);
  }
});

test("back office, sign-in and order pages are excluded", () => {
  for (const path of ["/admin", "/admin/blog", "/login", "/thanh-toan/abc"]) assert.equal(isExcludedPath(path), true, path);
  for (const path of ["/", "/bai-viet/admin", "/administrator", "/preview/demo"]) assert.equal(isExcludedPath(path), false, path);
});

test("a click maps to at most one event", () => {
  assert.equal(classifyClick(null, "tel:0963456789"), "click_phone");
  assert.equal(classifyClick(null, "https://zalo.me/0963456789"), "click_zalo");
  assert.equal(classifyClick(null, "mailto:a@b.c"), "click_contact");
  assert.equal(classifyClick(null, "/lien-he"), "click_contact");
  assert.equal(classifyClick(null, "/#contact"), "click_contact");
  assert.equal(classifyClick("request_quote", "/lien-he"), "request_quote");
  assert.equal(classifyClick("generate_lead", null), null);
  assert.equal(classifyClick(null, "/bai-viet/x"), null);
  assert.equal(classifyClick(null, "https://notzalo.me/1"), null);
});
