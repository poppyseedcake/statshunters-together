import { test } from "node:test";
import assert from "node:assert/strict";
import { columns, visits, riders, crossings } from "./src/ride.ts";

for (const [i, rider] of riders.entries()) {
  test(
    rider.name + " has one edge-connected region with no diagonal shortcuts",
    () => {
      const bit = 1 << i;
      const region = spreadFrom(
        visits.findIndex((v) => v & bit),
        bit,
      );
      assert.deepEqual(
        [...region.keys()].sort((a, b) => a - b),
        visits.flatMap((v, k) => (v & bit ? [k] : [])),
      );
      for (let k = 0; k < visits.length - columns; k++) {
        if (k % columns === columns - 1) continue;
        const block = [k, k + 1, k + columns, k + columns + 1]
          .map((n) => Number(region.has(n)))
          .join("");
        assert.ok(
          block !== "1001" && block !== "0110",
          "corner contact at " + k,
        );
      }
    },
  );
}
test("the route follows adjacent tiles and matches the example in the README", () => {
  const keys = [...crossings.keys()];
  assert.equal(keys.length, 11);
  for (let i = 1; i < keys.length; i++) {
    const [a, b] = [keys[i - 1], keys[i]];
    assert.equal(
      Math.abs((a % columns) - (b % columns)) +
        Math.abs(Math.floor(a / columns) - Math.floor(b / columns)),
      1,
    );
  }
  assert.deepEqual(
    riders.map((_, i) => keys.filter((k) => !(visits[k] & (1 << i))).length),
    [6, 8, 8],
  );
});

function spreadFrom(start, bit) {
  const depth = new Map([[start, 0]]);
  for (const [k, d] of depth) {
    for (const n of [k - 1, k + 1, k - columns, k + columns]) {
      if (
        Math.abs((k % columns) - (n % columns)) > 1 ||
        !(visits[n] & bit) ||
        depth.has(n)
      )
        continue;
      depth.set(n, d + 1);
    }
  }
  return depth;
}
