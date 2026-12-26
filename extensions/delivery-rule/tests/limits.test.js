import path from "path";
import { beforeAll, describe, expect, test } from "vitest";
import { CART_SIZES, bulkyLines, limitedRunner, names } from "../../../tests/limits.js";

describe("Platform limits", () => {
  let run;

  beforeAll(async () => {
    run = await limitedRunner(path.dirname(__dirname));
  }, 120000);

  test.each(CART_SIZES)("%i lines", (count) => {
    const options = [...names("Hidden"), "Standard"].map((title, index) => ({ handle: `handle-${index}`, title }));
    const input = {
      shop: { metafield: { jsonValue: { hidden_delivery: names("Hidden") } } },
      cart: {
        deliveryGroups: [
          { deliveryOptions: options, cartLines: bulkyLines(count).map(({ merchandise }) => ({ merchandise })) },
        ],
      },
    };
    const { output } = run(input, count);
    expect(output.operations).toHaveLength(20);
  }, 20000);
});
