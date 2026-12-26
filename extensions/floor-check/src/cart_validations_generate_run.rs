use super::schema;
use schema::cart_validations_generate_run::input::cart::lines::Merchandise;
use shopify_function::prelude::*;
use shopify_function::Result;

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
    let has_bulky = input
        .cart()
        .lines()
        .iter()
        .any(|line| is_bulky(line.merchandise()));

    // The notice removes its mark when the buyer chooses pickup, but that save can fail.
    let groups = input.cart().delivery_groups();
    let is_pickup = !groups.is_empty()
        && groups.iter().all(|group| {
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

    let errors = if is_completion && is_required && is_missing && has_bulky && !is_pickup {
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
