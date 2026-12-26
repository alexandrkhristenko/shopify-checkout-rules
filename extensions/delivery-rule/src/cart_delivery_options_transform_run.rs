use super::schema;
use schema::cart_delivery_options_transform_run::input::cart::delivery_groups::cart_lines::Merchandise;
use shopify_function::prelude::*;
use shopify_function::Result;

#[shopify_function]
fn cart_delivery_options_transform_run(
    input: schema::cart_delivery_options_transform_run::Input,
) -> Result<schema::CartDeliveryOptionsTransformRunResult> {
    let mut operations = vec![];
    if let Some(metafield) = input.shop().metafield() {
        let hidden = &metafield.json_value().hidden_delivery;
        for group in input.cart().delivery_groups() {
            if !group
                .cart_lines()
                .iter()
                .any(|line| is_bulky(line.merchandise()))
            {
                continue;
            }
            let options = hidden.select(
                group.delivery_options(),
                |option| option.title().map(String::as_str),
                |_| true,
            );
            operations.extend(options.into_iter().map(|option| {
                schema::Operation::DeliveryOptionHide(schema::DeliveryOptionHideOperation {
                    delivery_option_handle: option.handle().clone(),
                })
            }));
        }
    }
    Ok(schema::CartDeliveryOptionsTransformRunResult { operations })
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
