//! Settings that the functions share.

use shopify_function::wasm_api::{
    read::{Deserialize, Error},
    Value,
};

const MAX_NAMES: usize = 20;

/// Rules from the shop metafield. An invalid setting turns off only its own rule:
/// a wrong setting must never stop a sale.
#[derive(Default)]
pub struct Rules {
    pub max_units: Option<i32>,
    pub hidden_delivery: Names,
    pub hidden_payment: Names,
    pub require_floor: bool,
}

impl Deserialize for Rules {
    fn deserialize(value: &Value) -> Result<Self, Error> {
        if !value.is_obj() {
            return Ok(Self::default());
        }
        Ok(Self {
            max_units: units(&value.get_obj_prop("max_units")),
            hidden_delivery: names(&value.get_obj_prop("hidden_delivery")).unwrap_or_default(),
            hidden_payment: names(&value.get_obj_prop("hidden_payment")).unwrap_or_default(),
            require_floor: value.get_obj_prop("require_floor").as_bool() == Some(true),
        })
    }
}

fn units(value: &Value) -> Option<i32> {
    let units = value.as_number()?;
    let is_valid = units.fract() == 0.0 && units >= 1.0 && units <= f64::from(i32::MAX);
    is_valid.then_some(units as i32)
}

fn names(value: &Value) -> Option<Names> {
    let len = value.array_len().filter(|len| *len <= MAX_NAMES)?;
    (0..len)
        .map(|index| {
            let name = normalize(&value.get_at_index(index).as_string()?);
            (!name.is_empty()).then_some(name)
        })
        .collect::<Option<Vec<_>>>()
        .map(Names)
}

fn normalize(name: &str) -> String {
    name.trim().to_lowercase()
}

/// Names of delivery or payment methods to hide.
#[derive(Default)]
pub struct Names(Vec<String>);

impl Names {
    /// The methods to hide. The rule hides nothing if no usable method would remain,
    /// because the buyer could not finish the checkout.
    pub fn select<'a, T>(
        &self,
        methods: &'a [T],
        name: impl Fn(&T) -> Option<&str>,
        is_usable: impl Fn(&T) -> bool,
    ) -> Vec<&'a T> {
        let (hidden, remaining): (Vec<&T>, Vec<&T>) = methods
            .iter()
            .partition(|method| name(method).is_some_and(|name| self.0.contains(&normalize(name))));
        if remaining.into_iter().any(is_usable) {
            hidden
        } else {
            vec![]
        }
    }
}
