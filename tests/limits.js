import { execFileSync } from "child_process";
import { expect } from "vitest";
import { buildFunction, getFunctionInfo } from "@shopify/shopify-function-test-helpers";

// https://shopify.dev/docs/api/functions/latest#resource-limits
// Limits grow in proportion to the number of lines above 200.
const LINES = 200;
const MAX_INSTRUCTIONS = 11_000_000;
const MAX_INPUT_BYTES = 128_000;
const MAX_OUTPUT_BYTES = 40_000;

export const CART_SIZES = [200, 500];

export const names = (prefix) => Array.from({ length: 20 }, (_, index) => `${prefix} method number ${index}`);

export const bulkyLines = (count) =>
  Array.from({ length: count }, () => ({
    quantity: 1,
    merchandise: { __typename: "ProductVariant", product: { metafield: { value: "true" } } },
  }));

/** Builds the function, and returns a runner that checks the platform limits. */
export async function limitedRunner(functionDir) {
  await buildFunction(functionDir);
  const info = await getFunctionInfo(functionDir);
  const [{ inputQueryPath, export: exportName }] = Object.values(info.targeting);

  return (input, lineCount) => {
    const result = JSON.parse(
      execFileSync(
        info.functionRunnerPath,
        [
          "-f", info.wasmPath,
          "--export", exportName,
          "--json",
          "--schema-path", info.schemaPath,
          "--query-path", inputQueryPath,
        ],
        { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
      ),
    );
    const scale = lineCount / LINES;
    expect(result.success).toBe(true);
    expect(JSON.stringify(input).length).toBeLessThan(MAX_INPUT_BYTES * scale);
    expect(result.instructions).toBeLessThan(MAX_INSTRUCTIONS * scale);
    expect(JSON.stringify(result.output).length).toBeLessThan(MAX_OUTPUT_BYTES * scale);
    return result;
  };
}
