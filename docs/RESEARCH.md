# Checkout rules on Shopify: constraints

Checked against shopify.dev and a dev store on 2026-12-27, except the items under "Not verified".

## Constraints that shape the design

| Constraint | Consequence |
| --- | --- |
| Checkout UI extensions in the information, shipping and payment steps need Shopify Plus | The rules themselves are Functions. The UI only explains them and collects details |
| Validation Functions run on the server and also cover express checkouts | The unit limit is a Function, not a check in the UI |
| By default, checkout continues if a validation run fails | The app keeps this default, so a bug never stops all sales |
| UI extensions cannot change cart metafields in accelerated checkouts such as Apple Pay and Google Pay | Delivery details can be missing on an order. The order pages must handle that |
| `useBuyerJourneyIntercept`, which lets a UI extension block checkout, is deprecated in API version 2026-10 in favor of Validation Functions | A Validation Function requires the floor |
| Changing cart attributes from a checkout UI extension is deprecated in favor of cart metafields | The answers are cart metafields, which Shopify copies to the order |
| A definition of an order metafield needs the `write_orders` scope | The app asks for it only for the floor and the lift |
| Order metafields from the app configuration cannot be pinned (`UNSUPPORTED_PINNING`), and the order page in the admin shows only pinned ones | The app creates them through the API |
| Cart metafields reach a UI extension before the product and shop ones | Until all of them arrive, the notice does not change the saved answers |
| Shopify refuses every cart change for which a Validation Function returns an error, also one that removes units | The unit limit applies from the checkout on, not in the cart |
| Delivery and payment Functions can hide, rename and reorder methods, but do not run in the cart | Buyers see these rules only at checkout |
| A store can activate at most 25 Functions of each of these types | One Function of each type covers the whole store |
| Web pixels of apps run in a strict sandbox, and wait for consent where the law requires it | The pixel gives trends, not exact counts |
| Checkout UI extensions can publish custom events, and only web pixels receive them | The checkout block publishes an event, and the pixel sends it on |

## Verified on the demo store

| Check | Result |
| --- | --- |
| Check out with 4 bulky units and a limit of 3 | The checkout shows the message of the Function. The cart lets the buyer remove units one by one |
| Hide the delivery method "Ekspresowa" | Checkout shows only "Standardowa" |
| Hide the payment method "Cash on Delivery (COD)" | Checkout offers it for a small product, and only the credit card for a bulky one |
| Hide the payment method "Gift card" | The discount field no longer accepts gift cards |
| Reload the checkout after entering the floor | The floor and the lift stay |
| Enter the floor 999, then clear the required floor | The field shows an error both times. A valid floor removes it |
| Replace the bulky product with a small one | The notice disappears and the saved answers are removed |
| Pay without the required floor | The checkout refuses the order until the buyer enters the floor |
| Place a test order with a floor | The Thank you page, the Order status page and the order metafields have the floor and the lift |
| Open the checkout with a bulky product and an events address | The pixel sends `notice_shown` once, also after a reload. With a small product it sends nothing |
| Activate the pixel from the app page | It needs the `write_pixels` and `read_customer_events` scopes. Before that, the `webPixel` query answers with the error `RESOURCE_NOT_FOUND` |
| Names in an English checkout | The Function receives the Polish delivery names, the same ones that checkout shows |
| Payment entries in the input | "Deferred", "(for testing) Bogus Gateway" and "Gift card". Checkout does not show "Deferred" |

## Not verified

- Names of delivery methods in a store that translates them.
- What the buyer sees if every delivery method is hidden.
- Pickup in checkout: the demo store does not offer it, so only the tests cover it.
- The button that saves the floor again after an error. Only the tests make a save fail.
- Whether an express payment is refused after a visit to the checkout without a floor.
- That a receiver gets the `order_completed` event. After a test order the pixel cleared its stored notice, which it does just before sending.
