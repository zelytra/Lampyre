use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use lampyre_server::{Store, router, save};
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tracing_subscriber::EnvFilter;

const DEFAULT_ADDRESS: &str = "127.0.0.1:8080";
const TEND_EVERY: Duration = Duration::from_secs(60);

#[tokio::main]
async fn main() -> std::io::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    lampyre_engine::check_rules();
    let store = Arc::new(Store::default());
    // Without a place to keep them, the games end with the process.
    let copy = std::env::var_os("LAMPYRE_SAVE").map(PathBuf::from);
    if let Some(path) = &copy {
        match save::read(&store, path) {
            Ok(lost) => tracing::info!(sessions = store.len(), lost, "took the sessions back"),
            Err(error) => tracing::error!(%error, "cannot read the saved sessions"),
        }
    }
    tokio::spawn(tend(store.clone(), copy.clone()));

    let address = std::env::var("LAMPYRE_ADDRESS").unwrap_or_else(|_| DEFAULT_ADDRESS.into());
    let listener = TcpListener::bind(&address).await?;
    tracing::info!("listening on {}", listener.local_addr()?);

    // No draining: the players reconnect by themselves, and find their game again.
    let mut terminate = signal(SignalKind::terminate())?;
    let result = tokio::select! {
        result = axum::serve(listener, router(store.clone())) => result,
        _ = terminate.recv() => Ok(()),
        _ = tokio::signal::ctrl_c() => Ok(()),
    };
    keep(&store, copy.as_deref());
    result
}

/// Writes the sessions down. A full or missing disk costs the copy, not the games being played.
fn keep(store: &Store, copy: Option<&Path>) {
    if let Some(path) = copy
        && let Err(error) = save::write(store, path)
    {
        tracing::error!(%error, "cannot save the sessions");
    }
}

/// Forgets what was abandoned, and keeps a copy of the rest in case the process is killed.
async fn tend(store: Arc<Store>, copy: Option<PathBuf>) {
    let mut tick = tokio::time::interval(TEND_EVERY);
    loop {
        tick.tick().await;
        let swept = store.sweep(Instant::now());
        if swept > 0 {
            tracing::info!(swept, "forgot abandoned sessions");
        }
        keep(&store, copy.as_deref());
    }
}
