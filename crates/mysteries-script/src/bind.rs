//! Rhai adapter for `ModApi` (T-120).

use alloc::boxed::Box;
use alloc::rc::Rc;
use core::cell::RefCell;

use rhai::{Engine, EvalAltResult, ImmutableString, Position, INT};

use crate::api::{ApiError, ModApi};

type Shared<A> = Rc<RefCell<A>>;
type Res<T> = Result<T, Box<EvalAltResult>>;

fn fail(e: ApiError) -> Box<EvalAltResult> {
    let code: INT = match e {
        ApiError::UnknownStat => 1,
        ApiError::UndeclaredField => 2,
        ApiError::NoEnchantTarget => 3,
        ApiError::BadDie => 4,
        ApiError::BadName => 5,
        ApiError::BadPlane => 6,
    };
    Box::new(EvalAltResult::ErrorRuntime(code.into(), Position::NONE))
}

/// Registers `stat`, `get`, `set`, `has_tag`, `add_enchantment`, `rng`, `emit` and `seat` on
/// `engine`, all over `api`.
pub fn bind<A: ModApi + 'static>(engine: &mut Engine, api: &Shared<A>) {
    let a = api.clone();
    engine.register_fn("stat", move |name: ImmutableString| -> Res<INT> {
        a.borrow().stat(&name).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("get", move |name: ImmutableString| -> Res<INT> {
        a.borrow().get(&name).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("set", move |name: ImmutableString, value: INT| -> Res<()> {
        a.borrow_mut().set(&name, value).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("has_tag", move |tag: ImmutableString| -> bool {
        a.borrow().has_tag(&tag)
    });
    let a = api.clone();
    engine.register_fn(
        "add_enchantment",
        move |record: ImmutableString| -> Res<()> {
            a.borrow_mut().add_enchantment(&record).map_err(fail)
        },
    );
    let a = api.clone();
    engine.register_fn("rng", move |sides: INT| -> Res<INT> {
        let sides = u32::try_from(sides).map_err(|_| fail(ApiError::BadDie))?;
        a.borrow_mut().rng(sides).map(INT::from).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn(
        "emit",
        move |name: ImmutableString, value: INT| -> Res<()> {
            a.borrow_mut().emit(&name, value).map_err(fail)
        },
    );
    let a = api.clone();
    engine.register_fn("seat", move || -> INT { a.borrow().seat() });
    let a = api.clone();
    engine.register_fn("turn", move || -> INT { a.borrow().turn() });
    let a = api.clone();
    engine.register_fn("time_of_day", move || -> INT { a.borrow().time_of_day() });
    let parse_plane = |name: &str| -> Result<i64, ApiError> {
        match name {
            "solarius" => Ok(0),
            "lunarius" => Ok(1),
            _ => Err(ApiError::BadPlane),
        }
    };
    let a = api.clone();
    engine.register_fn("is_day", move || -> Res<bool> {
        a.borrow().is_day(0).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("is_day", move |plane: INT| -> Res<bool> {
        a.borrow().is_day(plane).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("is_day", move |plane: ImmutableString| -> Res<bool> {
        let id = parse_plane(&plane).map_err(fail)?;
        a.borrow().is_day(id).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("is_night", move || -> Res<bool> {
        a.borrow().is_night(0).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("is_night", move |plane: INT| -> Res<bool> {
        a.borrow().is_night(plane).map_err(fail)
    });
    let a = api.clone();
    engine.register_fn("is_night", move |plane: ImmutableString| -> Res<bool> {
        let id = parse_plane(&plane).map_err(fail)?;
        a.borrow().is_night(id).map_err(fail)
    });
}
