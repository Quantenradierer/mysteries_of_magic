//! `#[derive(Tracked)]` for entity rows in `mysteries-core` (architecture §2, "Writes, patches and diffs").
//!
//! For a struct `X` with named fields it generates:
//! - `XWriter<'w, 'a>`, built with `XWriter::new(tx, key)`, with one `set_<field>` method per
//!   field. Each method writes through `Tx::set_field`, which records one `Set` op holding the
//!   field's previous value.
//! - `XWriter::FIELD_<FIELD>`, the `FieldKey` of each field. Keys are the field's position in
//!   the declaration, so reordering or inserting fields changes saved patches: never reorder.
//! - `impl Tracked for X`, which applies a field's bytes when a patch is undone or replayed.
//!
//! The generated code refers to `::mysteries_core` paths; `mysteries-core` declares `extern crate self as
//! mysteries_core` so the derive works inside it too.

use proc_macro::TokenStream;
use quote::{format_ident, quote};
use syn::{parse_macro_input, Data, DeriveInput, Fields};

#[proc_macro_derive(Tracked)]
pub fn derive_tracked(input: TokenStream) -> TokenStream {
    let input = parse_macro_input!(input as DeriveInput);
    match expand(&input) {
        Ok(tokens) => tokens.into(),
        Err(err) => err.to_compile_error().into(),
    }
}

fn expand(input: &DeriveInput) -> syn::Result<proc_macro2::TokenStream> {
    if !input.generics.params.is_empty() {
        return Err(syn::Error::new_spanned(
            &input.generics,
            "Tracked does not support generic rows",
        ));
    }
    let Data::Struct(data) = &input.data else {
        return Err(syn::Error::new_spanned(
            input,
            "Tracked derives on structs only",
        ));
    };
    let Fields::Named(fields) = &data.fields else {
        return Err(syn::Error::new_spanned(
            &data.fields,
            "Tracked needs named fields",
        ));
    };

    let name = &input.ident;
    let vis = &input.vis;
    let writer = format_ident!("{}Writer", name);
    let names: Vec<_> = fields
        .named
        .iter()
        .map(|f| f.ident.clone().expect("named field"))
        .collect();
    let types: Vec<_> = fields.named.iter().map(|f| &f.ty).collect();
    let setters: Vec<_> = names.iter().map(|n| format_ident!("set_{}", n)).collect();
    let consts: Vec<_> = names
        .iter()
        .map(|n| format_ident!("FIELD_{}", n.to_string().to_uppercase()))
        .collect();
    let indices: Vec<u16> = (0..names.len())
        .map(|i| u16::try_from(i).map_err(|_| syn::Error::new_spanned(name, "too many fields")))
        .collect::<syn::Result<_>>()?;

    Ok(quote! {
        #vis struct #writer<'w, 'a> {
            tx: &'w mut ::mysteries_core::tx::Tx<'a>,
            key: <#name as ::mysteries_core::state::Row>::Key,
        }

        impl<'w, 'a> #writer<'w, 'a> {
            pub fn new(
                tx: &'w mut ::mysteries_core::tx::Tx<'a>,
                key: <#name as ::mysteries_core::state::Row>::Key,
            ) -> Self {
                Self { tx, key }
            }

            #(
                pub const #consts: ::mysteries_core::state::FieldKey =
                    ::mysteries_core::state::FieldKey(#indices);
            )*

            #(
                /// Returns `false`, and records nothing, if the row is absent.
                pub fn #setters(&mut self, value: #types) -> bool {
                    self.tx.set_field::<#name, #types>(
                        &self.key,
                        Self::#consts,
                        |row| &mut row.#names,
                        value,
                    )
                }
            )*
        }

        impl ::mysteries_core::state::Tracked for #name {
            #[allow(unused_variables)]
            fn set_field_bytes(
                &mut self,
                field: ::mysteries_core::state::FieldKey,
                bytes: &[u8],
            ) -> bool {
                match field.0 {
                    #(
                        #indices => {
                            self.#names = ::mysteries_core::patch::decode_field(bytes);
                            true
                        }
                    )*
                    _ => false,
                }
            }
        }
    })
}
