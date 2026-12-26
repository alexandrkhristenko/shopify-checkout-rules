use shopify_function::prelude::*;
use std::process;

use rules::Rules;

pub mod cart_delivery_options_transform_run;

#[typegen("schema.graphql")]
pub mod schema {
    #[query("src/cart_delivery_options_transform_run.graphql", custom_scalar_overrides = {
        "Input.shop.metafield.jsonValue" => super::Rules,
    })]
    pub mod cart_delivery_options_transform_run {}
}

fn main() {
    log!("Please invoke a named export.");
    process::abort();
}
