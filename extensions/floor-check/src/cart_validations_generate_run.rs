use super::schema;
use schema::cart_validations_generate_run::input::cart::lines::Merchandise;
use shopify_function::prelude::*;
use shopify_function::Result;
use std::collections::HashSet;

#[shopify_function]
fn cart_validations_generate_run(
    input: schema::cart_validations_generate_run::Input,
) -> Result<schema::CartValidationsGenerateRunResult> {
    let is_completion = matches!(
        input.buyer_journey().step(),
        Some(schema::BuyerJourneyStep::CheckoutCompletion)
    );
    let is_required = input
        .shop()
        .metafield()
        .is_some_and(|metafield| metafield.json_value().require_floor);
    // The checkout notice sets this while its floor field is empty. A buyer who never saw the notice
    // has no field to fill in, so their order must go through. The mark stays on the cart, so an
    // express payment after a visit to the checkout is refused: the message says where the field is.
    let is_missing = input
        .cart()
        .metafield()
        .is_some_and(|metafield| metafield.value() == "true");
    // The notice saves the floor before it removes the mark, so a removal that failed is harmless.
    let has_floor = input.cart().floor().is_some();
    let bulky_ids: HashSet<&str> = input
        .cart()
        .lines()
        .iter()
        .filter(|line| is_bulky(line.merchandise()))
        .map(|line| line.id().as_str())
        .collect();

    // Nobody carries a collected item to a floor. The notice removes its mark when the buyer chooses
    // pickup, but that save can fail too.
    let mut bulky_groups = input
        .cart()
        .delivery_groups()
        .iter()
        .filter(|group| {
            group
                .cart_lines()
                .iter()
                .any(|line| bulky_ids.contains(line.id().as_str()))
        })
        .peekable();
    let is_collected = bulky_groups.peek().is_some()
        && bulky_groups.all(|group| {
            group.selected_delivery_option().is_some_and(|option| {
                matches!(
                    option.delivery_method_type(),
                    schema::DeliveryMethod::PickUp | schema::DeliveryMethod::PickupPoint
                )
            })
        });

    let is_polish = input.localization().language().iso_code() == "PL";
    let message = if is_polish {
        "Podaj piętro dla dużego produktu na stronie płatności i zapłać ponownie."
    } else {
        "Enter the floor for your large item on the checkout page, then pay again."
    };

    let is_refused = is_completion
        && is_required
        && is_missing
        && !has_floor
        && !bulky_ids.is_empty()
        && !is_collected;
    let errors = if is_refused {
        vec![schema::ValidationError {
            message: message.to_owned(),
            target: "$.cart".to_owned(),
        }]
    } else {
        vec![]
    };
    Ok(schema::CartValidationsGenerateRunResult {
        operations: vec![schema::Operation::ValidationAdd(
            schema::ValidationAddOperation { errors },
        )],
    })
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
