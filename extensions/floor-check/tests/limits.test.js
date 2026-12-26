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
      shop: { metafield: { jsonValue: { require_floor: true } } },
      localization: { language: { isoCode: "PL" } },
      buyerJourney: { step: "CHECKOUT_COMPLETION" },
      cart: {
        metafield: { value: "true" },
        deliveryGroups: [{ selectedDeliveryOption: { deliveryMethodType: "SHIPPING" } }],
        lines: bulkyLines(count).map(({ merchandise }) => ({ merchandise })),
      },
    };
    const { output } = run(input, count);
    expect(output.operations[0].validationAdd.errors).toHaveLength(1);
  }, 20000);
});
