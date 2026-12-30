# Checkout Rules

[![CI](https://github.com/oleksandr-khrystenko/shopify-checkout-rules/actions/workflows/ci.yml/badge.svg)](https://github.com/oleksandr-khrystenko/shopify-checkout-rules/actions/workflows/ci.yml)

A Shopify app for stores that sell large items next to small ones. The merchant marks a product as bulky, and the checkout applies the right rules and tells the buyer why. The app has no server and no database. Everything runs on Shopify.

[Watch the video](https://khrystenko.dev/shopify-apps#checkout-rules) (79 seconds, no sound).

| Checkout with a small item | Checkout with a large item |
| --- | --- |
| <img src="docs/images/checkout-small.png" alt="Checkout that offers standard and express delivery, credit card and cash on delivery"> | <img src="docs/images/checkout-large.png" alt="Checkout that offers only standard delivery and credit card, and asks for the floor and the lift"> |

The demo store is Polish: "Standardowa" is standard delivery, and "Ekspresowa" is express.

## Rules

- **Unit limit:** the most large items in one order.
- **Delivery:** hides the delivery methods that cannot carry a large item.
- **Payment:** hides payment methods, such as cash on delivery.
- **Delivery details:** asks for the floor and the lift, and can require the floor.

![Checkout with 4 large items and the message: You can order up to 3 large items at a time. Remove 1 to continue.](docs/images/unit-limit.png)

## How it works

```mermaid
flowchart LR
  block[Block on the product page in the admin] -->|bulky| product[(Product metafield)]
  home[App home page] -->|rules| shop[(Shop metafield)]
  product --> functions[4 Functions]
  shop --> functions
  functions --> checkout[Checkout]
  product --> notice[Checkout notice]
  shop --> notice
  notice --> checkout
  notice -->|floor, lift| cart[(Cart metafields)]
  cart --> functions
  cart -->|copied by Shopify| order[Order]
  notice -->|event| pixel[Web pixel]
  pixel --> address[Address of the merchant]
```

| Part | What it does | Built with |
| --- | --- | --- |
| [`unit-limit`](extensions/unit-limit) | Refuses orders over the limit | Validation Function, Rust |
| [`floor-check`](extensions/floor-check) | Refuses orders without a required floor | Validation Function, Rust |
| [`delivery-rule`](extensions/delivery-rule) | Hides delivery methods | Delivery Customization Function, Rust |
| [`payment-rule`](extensions/payment-rule) | Hides payment methods | Payment Customization Function, Rust |
| [`checkout-notice`](extensions/checkout-notice) | Explains the rules, asks for the delivery details and shows them on the Thank you page | Checkout UI extension, Preact |
| [`order-notice`](extensions/order-notice) | Shows the delivery details on the Order status page | Customer account UI extension, Preact |
| [`rules-pixel`](extensions/rules-pixel) | Reports how many buyers see the notice and then order | Web pixel, JavaScript |
| [`app-home`](extensions/app-home) | Edits the rules, and turns the Functions and the pixel on and off | Admin UI extension, Preact |
| [`bulky-product`](extensions/bulky-product) | Marks a product as bulky | Admin UI extension, Preact |

The Functions share [one Rust crate](crates/rules) that reads the settings.

### Settings

![App home page with a limit of 3 units, a hidden delivery method and a hidden payment method](docs/images/app-home.png)

### Delivery details on the order

![Order page in the admin with the delivery floor and the lift](docs/images/order.png)

## Decisions

- **The server enforces the rules, the UI only explains them.** Shopify has deprecated the way for UI extensions to block checkout, so a Validation Function requires the floor.
- **The limit applies at checkout, not in the cart.** Shopify refuses every cart change that returns an error, even one that removes units. A limit in the cart would lock a cart that is already over it.
- **The rules do not hide the last method.** If a rule would hide every delivery or payment method, it hides nothing.
- **A failed save does not trap the buyer.** The floor is saved before the mark "floor is missing" is removed, the Function accepts a cart that has both, and the notice offers to try again.
- **Invalid settings turn off one rule, not the checkout.** Each rule is read on its own.
- **Large carts stay within the platform limits.** Tests check the instructions of each Function on carts with 200 and 500 lines.
- **The pixel sends no personal data.** An event holds its name, the number of large items and the active rules.

The [spec](docs/SPEC.md) has the full rules, and the [research](docs/RESEARCH.md) lists the platform constraints and the checks on the demo store.

## Run it

You need:

- Node.js 24.5 or later, or 22.20 or later in version 22
- Rust with the `wasm32-unknown-unknown` target
- a Shopify development store

```sh
git clone https://github.com/oleksandr-khrystenko/shopify-checkout-rules.git
cd shopify-checkout-rules
npm install
```

Create an app in the [Dev Dashboard](https://dev.shopify.com/dashboard) and put its client ID in `client_id` in `shopify.app.toml`. Do not use `shopify app config link`: it can remove settings that this app needs from the file.

```sh
npm run dev
```

Then, in the admin of your store:

1. Open a product, add the **Bulky product** block and mark the product as bulky. Pin the block to keep it on product pages.
2. Open **Checkout Rules**, set the rules and click **Save rules**.
3. Open the checkout editor and add the **Large item notice** block to the checkout and the Thank you page, and the **Large item details** block to the Order status page.

## Test

```sh
npm test
npm run typecheck
```

The tests need no Shopify account. They run the compiled Functions on carts with known results, and render the checkout notice, the Thank you page and the settings page with a fake Shopify: a refused save, a buyer who collects the item, a Function that cannot be turned on. CI runs all of this, `cargo fmt` and `clippy` on every push to `main` and every pull request.

## Limitations

- The checkout notice, and custom apps that contain Functions, work only on Shopify Plus and development stores.
- Buyers see the texts in English or Polish. Other languages show English.
- Methods are matched by name. If the merchant renames a delivery or payment method, they must also change its name in the app.
- If the merchant turns a Function off in the store settings and not in the app, the checkout notice still mentions its rule.
- Shopify lists some entries that are not real payment methods, such as gift cards. The app knows them by their English names.
- Express checkouts, such as Apple Pay, skip the questions about the floor and the lift. The order pages then ask the buyer to contact the store.
- Pixel numbers are incomplete, because buyers can refuse tracking.
- The repository has no server that receives the pixel events.

## Author

Built by [Oleksandr Khrystenko](https://khrystenko.dev), senior web developer & team lead.

## License

[MIT](LICENSE)
