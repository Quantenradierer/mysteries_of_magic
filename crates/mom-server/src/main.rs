//! `cargo run -p mom-server`. Config by environment variable: `MOM_SERVER_ADDR` (default
//! `127.0.0.1:8080`).

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let addr = std::env::var("MOM_SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    eprintln!("mom-server listening on {}", listener.local_addr()?);
    mom_server::serve(listener, mom_server::Server::default()).await
}
