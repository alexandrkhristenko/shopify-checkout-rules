import path from "path";
import { beforeAll, describe, expect, test } from "vitest";
import { CART_SIZES, bulkyLines, limitedRunner, names } from "../../../tests/limits.js";

describe("Platform limits", () => {
  let run;

  beforeAll(async () => {
    run = await limitedRunner(path.dirname(__dirname));
  }, 120000);

  test.each(CART_SIZES)("%i lines", (count) => {
    const methods = [...names("Hidden"), "Credit card"].map((name, index) => ({
      id: `gid://shopify/PaymentCustomizationPaymentMethod/${index}`,
      name,
    }));
    const input = {
      shop: { metafield: { jsonValue: { hidden_payment: names("Hidden") } } },
      paymentMethods: methods,
      cart: { lines: bulkyLines(count).map(({ merchandise }) => ({ merchandise })) },
    };
    const { output } = run(input, count);
    expect(output.operations).toHaveLength(20);
  }, 20000);
});
