# Checkout rules on Shopify: constraints

Checked against shopify.dev and a dev store on 2026-12-27, except the items under "To verify".

## Constraints that shape the design

| Constraint | Consequence |
| --- | --- |
| Checkout UI extensions in the information, shipping and payment steps need Shopify Plus | The rules themselves are Functions. The UI only explains them and collects details |
| Validation Functions run on the server and also cover express checkouts | The unit limit is a Function, not a check in the UI |
| By default, checkout continues if a validation run fails | The app keeps this default, so a bug never stops all sales |
| UI extensions cannot change cart attributes in accelerated checkouts such as Apple Pay and Google Pay | Delivery details can be missing on an order. The order pages must handle that |
| A merchant can refuse to let a UI extension block checkout | The delivery form also works as an optional form |
| Delivery and payment Functions can hide, rename and reorder methods, but do not run in the cart | Buyers see the unit limit in the cart, and the other rules only at checkout |
| A store can activate at most 25 Functions of each of these types | One Function of each type covers the whole store |
| Web pixels of apps run in a strict sandbox, and wait for consent where the law requires it | The pixel gives trends, not exact counts |
| Checkout UI extensions can publish custom events, and only web pixels receive them | The checkout block publishes an event, and the pixel sends it on |

## Verified on the demo store

| Check | Result |
| --- | --- |
| Add 4 bulky units to the cart with a limit of 3 | The cart refuses them and returns the message of the Function |
| Hide the delivery method "Ekspresowa" | Checkout shows only "Standardowa" |
| Hide the payment method "Gift card" | The discount field no longer accepts gift cards |
| Names in an English checkout | The Function receives the Polish delivery names, the same ones that checkout shows |
| Payment entries in the input | "Deferred", "(for testing) Bogus Gateway" and "Gift card". Checkout does not show "Deferred" |

## To verify on the demo store

- Names of delivery methods in a store that translates them.
- Hiding cash on delivery. The demo store does not offer it.
- What the buyer sees if every delivery method is hidden.
- Where cart attributes appear on the order in the admin.
- Which scopes the app needs to activate the Functions and the pixel from its home page.
- Whether an app block works on the Order status page of the demo store.
