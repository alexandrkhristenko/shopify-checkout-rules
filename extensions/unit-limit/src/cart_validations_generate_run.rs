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

    let errors = match limit {
        Some(limit) if units > limit => vec![schema::ValidationError {
            message: message(limit, units),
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

fn message(limit: i32, units: i32) -> String {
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
