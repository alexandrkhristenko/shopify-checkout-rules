use super::schema;
use schema::cart_validations_generate_run::input::cart::lines::Merchandise;
use shopify_function::prelude::*;
use shopify_function::Result;

#[shopify_function]
fn cart_validations_generate_run(
    input: schema::cart_validations_generate_run::Input,
) -> Result<schema::CartValidationsGenerateRunResult> {
    let limit = input
        .shop()
        .metafield()
        .and_then(|metafield| metafield.json_value().max_units);
    let units = input
        .cart()
        .lines()
        .iter()
        .filter(|line| is_bulky(line.merchandise()))
        .fold(0i32, |sum, line| sum.saturating_add(*line.quantity()));

    // Shopify refuses every cart change that returns an error, also one that removes units. A cart
    // that is already over the limit must stay editable, so the limit applies from the checkout on.
    let is_cart = matches!(
        input.buyer_journey().step(),
        Some(schema::BuyerJourneyStep::CartInteraction)
    );

    let is_polish = input.localization().language().iso_code() == "PL";

    let errors = match limit {
        Some(limit) if units > limit && !is_cart => vec![schema::ValidationError {
            message: message(limit, units, is_polish),
            target: "$.cart".to_owned(),
        }],
        _ => vec![],
    };
    Ok(schema::CartValidationsGenerateRunResult {
        operations: vec![schema::Operation::ValidationAdd(
            schema::ValidationAddOperation { errors },
        )],
    })
}

fn message(limit: i32, units: i32, is_polish: bool) -> String {
    if is_polish {
        return format!(
            "Limit dużych produktów w jednym zamówieniu: {limit}. Usuń z koszyka: {}.",
            units - limit
        );
    }
    let items = if limit == 1 { "item" } else { "items" };
    format!(
        "You can order up to {limit} large {items} at a time. Remove {} to continue.",
        units - limit
    )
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
