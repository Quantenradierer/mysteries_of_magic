//! `cargo run -p mysteries-server`. Config by environment variable: `MYSTERIES_SERVER_ADDR` (default
//! `127.0.0.1:8080`), `MYSTERIES_SERVER_GRACE_SECS` (the seconds a dropped human keeps the seat before
//! the AI takes it, default 60), `MYSTERIES_SERVER_CORE` (the Core content directory) and `MYSTERIES_CORS_ORIGINS` (allowed browser origins, `*` for any; default local pages only) and `MYSTERIES_SERVER_DATA` (a directory for game snapshots; unset means
//! games live in memory only). With a data directory, the games found there resume at start.
//! `mysteries-server --health` asks the local server's `/health` and exits 0 when it answers (the
//! container healthcheck, so the image needs no curl).

#[tokio::main]
async fn main() -> std::io::Result<()> {
    match std::env::args().nth(1).as_deref() {
        Some("--version" | "-V") => {
            let info = mysteries_server::server_version();
            println!(
                "mysteries-server {} (built {})",
                mysteries_server::version_string(),
                info.build_time
            );
            return Ok(());
        }
        Some("--health") => return health_probe(),
        _ => {}
    }

    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |panic_info| {
        eprintln!(
            "[mysteries-server {}] panic occurred",
            mysteries_server::version_string()
        );
        default_hook(panic_info);
    }));

    let addr = std::env::var("MYSTERIES_SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    let grace = std::env::var("MYSTERIES_SERVER_GRACE_SECS")
        .ok()
        .and_then(|secs| secs.parse().ok())
        .map_or(
            mysteries_server::DEFAULT_GRACE,
            std::time::Duration::from_secs,
        );
    eprintln!(
        "mysteries-server {} listening on {}",
        mysteries_server::version_string(),
        listener.local_addr()?
    );
    let mut server = mysteries_server::Server::default().with_grace(grace);
    // `MYSTERIES_SERVER_CORE` is the Core content mod's directory (default `data/core-content`);
    // without it, `core-content` games play the engine's own online rules.
    let core =
        std::env::var("MYSTERIES_SERVER_CORE").unwrap_or_else(|_| "data/core-content".into());
    match mysteries_server::load_core_content(std::path::Path::new(&core)) {
        Ok(content) => server = server.with_core_content(content),
        Err(e) => eprintln!("mysteries-server: no Core content from {core}: {e}"),
    }
    // `MYSTERIES_CORS_ORIGINS`: the browser origins allowed to call the server, comma-separated (T-834a).
    if let Ok(list) = std::env::var("MYSTERIES_CORS_ORIGINS") {
        server = server.with_cors_origins(&list);
    }
    if let Ok(dir) = std::env::var("MYSTERIES_SERVER_DATA") {
        server = server.with_snapshot_dir(dir)?;
        eprintln!("mysteries-server resumed {} games", server.restore()?);
    } else {
        let bug_dir =
            std::env::var("MYSTERIES_SERVER_BUG_REPORTS").unwrap_or_else(|_| "bug-reports".into());
        server = server.with_bug_reports_dir(bug_dir)?;
    }
    mysteries_server::serve(listener, server).await
}

/// One blocking `GET /health` against `MYSTERIES_SERVER_ADDR` (an unspecified host means loopback).
fn health_probe() -> std::io::Result<()> {
    use std::io::{Read, Write};
    let addr = std::env::var("MYSTERIES_SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let port = addr.rsplit(':').next().unwrap_or("8080");
    let mut conn = std::net::TcpStream::connect(format!("127.0.0.1:{port}"))?;
    conn.set_read_timeout(Some(std::time::Duration::from_secs(3)))?;
    conn.write_all(b"GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")?;
    let mut reply = String::new();
    conn.read_to_string(&mut reply)?;
    if reply.starts_with("HTTP/1.1 200") {
        Ok(())
    } else {
        Err(std::io::Error::other("health check failed"))
    }
}
