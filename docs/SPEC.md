# Checkout Rules: spec

Status: built. Approved on 2026-12-27.

## Goal

A merchant sells large items, such as furniture, next to small ones. The merchant marks a product as bulky. The checkout then applies the right rules, and tells the buyer why. The app has no server and no database.

## Rules

| Rule | Applies when | Effect |
| --- | --- | --- |
| Unit limit | The cart has more bulky units than the limit | The checkout refuses the order and shows the limit |
| Delivery | A delivery group has a bulky product | The delivery methods that the merchant listed are hidden for that group |
| Payment | The cart has a bulky product | The payment methods that the merchant listed are hidden |
| Floor | The cart has a bulky product and the notice asked for the floor | The buyer cannot place the order without it |

- The limit counts all bulky units in the cart, across products.
- The cart itself accepts more units. Shopify refuses every cart change that returns an error, even one that removes units, so a limit in the cart would lock carts that are already over it.
- Methods are matched by their full name, without regard to case.
- The delivery rule never hides the last method of a group. If it would, it hides nothing.
- The payment rule does the same. Gift cards, store credit and Shopify's internal `Deferred` entry do not count as a remaining method, because they may not cover the order.
- Each rule is optional. Invalid settings turn off only the rule that they belong to.

## Settings

| Data | Owner | Metafield | Edited in |
| --- | --- | --- | --- |
| Product is bulky | Product | `$app:bulky` | Block on the product page in the admin |
| Rules | Shop | `$app:rules` | App home page |

```json
{
  "max_units": 3,
  "hidden_delivery": ["Pickup point"],
  "hidden_payment": ["Cash on Delivery (COD)"],
  "require_floor": true
}
```

## Parts

1. **`unit-limit`**: Cart and Checkout Validation Function in Rust.
2. **`delivery-rule`**: Delivery Customization Function in Rust.
3. **`payment-rule`**: Payment Customization Function in Rust.
4. **`floor-check`**: a second Validation Function in Rust. It requires the floor when the order is placed.
5. **`checkout-notice`**: checkout UI extension. It explains the active rules and asks for the floor and whether there is a lift. The Thank you page shows the answers.
6. **`order-notice`**: customer account UI extension. The Order status page shows the same answers.
7. **`rules-pixel`**: web pixel. It sends an event when the notice is shown and when an order with a bulky product is completed.
8. **`bulky-product`**: admin block that marks a product as bulky.
9. **`app-home`**: app home page. It edits the rules and activates the Functions and the pixel. An empty field turns its rule off: saving then disables the Function too.

The four Functions share one Rust crate for the settings.

## Delivery details

- The answers are cart metafields of the app, `$app:floor` and `$app:lift`. Shopify copies them to the order, because the order has the same metafields with the "cart to order copyable" capability.
- The app creates the order metafields when the merchant saves the rules, and pins them, so that the order page shows them. Until then the notice does not ask for the floor.
- These order metafields need the `write_orders` scope. The app does not read or change orders in any other way. Cart attributes need no scope, but Shopify has deprecated changing them from checkout extensions.
- The merchant chooses in the app whether the floor is required.
- `floor-check` enforces it, not the notice: Shopify has deprecated the way for UI extensions to block checkout.
- While a required floor is empty, the notice sets the cart metafield `$app:floor_missing`. `floor-check` refuses only carts with that mark, so buyers who never saw the notice, such as in an express checkout from the product page, can still order.
- The mark stays on the cart. If a buyer leaves the checkout and then pays with an express button, the order is refused, and the message says where to enter the floor.
- `floor-check` never refuses an order when the buyer collects every bulky item. Small items do not matter.
- `floor-check` accepts a cart that has a floor, also when the mark is still there because its removal failed.
- If the order no longer has a bulky product, or the buyer collects it, the notice removes the answers.
- Express checkouts skip the form. The Thank you and Order status pages then ask the buyer to contact the store.

## Pixel

- Events hold no personal data: only the event name, the number of bulky units and which rules were active.
- The events are `notice_shown`, once when a checkout first has a bulky product, and `order_completed`, with the latest number of units.
- The checkout notice publishes a custom event, and the pixel reads it. Anyone can publish custom events from the browser, so the pixel sends on only known values.
- The pixel runs only for buyers who allow analytics. Its data is not for marketing or sale.
- The merchant sets an HTTPS address that receives the events. Without an address the pixel is not activated, and clearing the address deletes it.
- The request is a POST with a JSON body, sent without CORS. The receiver needs no special headers, but the pixel cannot see if it failed.
- The repository has no receiver.

## Limitations

- The checkout notice needs Shopify Plus or a development store.
- Buyers see the texts in English or Polish. Other languages show English.
- If the merchant renames a delivery or payment method, they must also change its name in the app.
- Pixel numbers are incomplete, because buyers can refuse tracking.

## Tests

- Functions: fixtures for each rule, empty and invalid settings, the last method of a group, several delivery groups, and platform limits on carts with 200 and 500 lines.
- Admin pages: unit tests for the form, for the stored settings, and for turning Functions on and off.
- UI: unit tests for the choice of messages, and tests that render the checkout notice, the Thank you page and the settings page with a fake Shopify.
- Pixel: unit tests for the events.
- One end-to-end check on the demo store: a bulky and a small product, from the cart to the Order status page.
- CI runs everything except the demo store check.
