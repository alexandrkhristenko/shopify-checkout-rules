use super::schema;
use schema::cart_payment_methods_transform_run::input::cart::lines::Merchandise;
use shopify_function::prelude::*;
use shopify_function::Result;

/// Entries that may not cover an order on their own, so they do not count as a remaining method.
/// "Deferred" is in the input of the demo store, but its checkout does not show it.
const NOT_ENOUGH: [&str; 3] = ["Deferred", "Gift card", "Redeemable payment method"];

#[shopify_function]
fn cart_payment_methods_transform_run(
    input: schema::cart_payment_methods_transform_run::Input,
) -> Result<schema::CartPaymentMethodsTransformRunResult> {
    let has_bulky = input
        .cart()
        .lines()
        .iter()
        .any(|line| is_bulky(line.merchandise()));
    let operations = match input.shop().metafield() {
        Some(metafield) if has_bulky => metafield
            .json_value()
            .hidden_payment
            .select(
                input.payment_methods(),
                |method| Some(method.name()),
                |method| !NOT_ENOUGH.contains(&method.name().as_str()),
            )
            .into_iter()
            .map(|method| {
                schema::Operation::PaymentMethodHide(schema::PaymentMethodHideOperation {
                    payment_method_id: method.id().clone(),
                    placements: None,
                })
            })
            .collect(),
        _ => vec![],
    };
    Ok(schema::CartPaymentMethodsTransformRunResult { operations })
}

fn is_bulky(merchandise: &Merchandise) -> bool {
    match merchandise {
        Merchandise::ProductVariant(variant) => variant
            .product()
            .metafield()
            .is_some_and(|metafield| metafield.value() == "true"),
        _ => false,
    }
}
