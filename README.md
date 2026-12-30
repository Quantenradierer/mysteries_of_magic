# Mysteries of Magic

A turn-based fantasy 4X game for the browser, with a deterministic Rust core that runs as WebAssembly in the browser and natively on the server.

Status: phase 0, toolchain spike. Design: [`docs/`](docs/README.md).

## Build

Needs Rust (via rustup, with the `wasm32-unknown-unknown` target), `wasm-pack`, Node 22+ and pnpm.

```sh
cargo test --workspace
pnpm install
pnpm dev        # open the printed URL; hashes must match `cargo test -p mysteries-core -- --nocapture`
```

## Licence

Code: AGPL-3.0-or-later (see `LICENSE`).
