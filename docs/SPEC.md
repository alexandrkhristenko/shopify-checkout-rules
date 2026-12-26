# Checkout Rules: spec

Status: approved on 2026-12-27.

## Goal

A merchant sells large items, such as furniture, next to small ones. The merchant marks a product as bulky. The checkout then applies the right rules, and tells the buyer why. The app has no server and no database.

## Rules

| Rule | Applies when | Effect |
| --- | --- | --- |
| Unit limit | The cart has more bulky units than the limit | The buyer cannot check out and sees the limit |
| Delivery | A delivery group has a bulky product | The delivery methods that the merchant listed are hidden for that group |
| Payment | The cart has a bulky product | The payment methods that the merchant listed are hidden |

- The limit counts all bulky units in the cart, across products.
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
  "hidden_payment": ["Cash on Delivery (COD)"]
}
```

## Parts

1. **`unit-limit`**: Cart and Checkout Validation Function in Rust.
2. **`delivery-rule`**: Delivery Customization Function in Rust.
3. **`payment-rule`**: Payment Customization Function in Rust.
4. **`checkout-notice`**: checkout UI extension. It explains the active rules and asks for the floor and whether there is a lift. The Thank you page shows the answers.
5. **`order-notice`**: customer account UI extension. The Order status page shows the same answers.
6. **`rules-pixel`**: web pixel. It sends an event when the notice is shown and when an order with a bulky product is completed.
7. **`bulky-product`**: admin block that marks a product as bulky.
8. **`app-home`**: app home page. It edits the rules and activates the Functions and the pixel. An empty field turns its rule off: saving then disables the Function too.

The three Functions share one Rust crate for the settings.

## Delivery details

- The answers are cart attributes, so the merchant sees them on the order without the app.
- The floor is required, if the merchant lets the extension block checkout. Otherwise it is optional.
- Express checkouts skip the form. The Thank you and Order status pages then ask the buyer to contact the store.

## Pixel

- Events hold no personal data: only the event name, the number of bulky units and which rules were active.
- The merchant sets an HTTPS address that receives the events. Without an address the pixel is not activated.
- The repository has no receiver.

## Limitations to state in the README

- The checkout notice needs Shopify Plus or a development store.
- If the merchant renames a delivery or payment method, they must also change its name in the app.
- Pixel numbers are incomplete, because buyers can refuse tracking.

## Tests

- Functions: fixtures for each rule, empty and invalid settings, the last method of a group, several delivery groups, and platform limits on carts with 200 and 500 lines.
- Admin pages: unit tests for the form, for the stored settings, and for turning Functions on and off.
- UI: unit tests for the choice of messages and for the validation of the form.
- Pixel: unit tests for the events.
- One end-to-end check on the demo store: a bulky and a small product, from the cart to the Order status page.
- CI runs everything except the demo store check.

## Order of work

1. Three Functions and the shared crate.
2. Admin block and app home page.
3. Checkout notice, Thank you and Order status pages.
4. Pixel.
5. CI, README and screenshots.
