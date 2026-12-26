import path from "path";
import { beforeAll, describe, expect, test } from "vitest";
import { CART_SIZES, bulkyLines, limitedRunner } from "../../../tests/limits.js";

describe("Platform limits", () => {
  let run;

  beforeAll(async () => {
    run = await limitedRunner(path.dirname(__dirname));
  }, 120000);

  test.each(CART_SIZES)("%i lines", (count) => {
    const input = {
      shop: { metafield: { jsonValue: { max_units: 3 } } },
      localization: { language: { isoCode: "PL" } },
      buyerJourney: { step: "CHECKOUT_COMPLETION" },
      cart: { lines: bulkyLines(count) },
    };
    const { output } = run(input, count);
    expect(output.operations[0].validationAdd.errors).toHaveLength(1);
  }, 20000);
});
