use std::sync::Arc;
use std::time::{Duration, Instant};

use lampyre_server::{Store, router};
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tracing_subscriber::EnvFilter;

const DEFAULT_ADDRESS: &str = "127.0.0.1:8080";
const SWEEP_EVERY: Duration = Duration::from_secs(60);

#[tokio::main]
async fn main() -> std::io::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    lampyre_engine::check_rules();
    let store = Arc::new(Store::default());
    tokio::spawn(sweep(store.clone()));

    let address = std::env::var("LAMPYRE_ADDRESS").unwrap_or_else(|_| DEFAULT_ADDRESS.into());
    let listener = TcpListener::bind(&address).await?;
    tracing::info!("listening on {}", listener.local_addr()?);

    // No draining: games live in memory and end with the process, so there is nothing to wait for.
    let mut terminate = signal(SignalKind::terminate())?;
    tokio::select! {
        result = axum::serve(listener, router(store)) => result,
        _ = terminate.recv() => Ok(()),
        _ = tokio::signal::ctrl_c() => Ok(()),
    }
}

async fn sweep(store: Arc<Store>) {
    let mut tick = tokio::time::interval(SWEEP_EVERY);
    loop {
        tick.tick().await;
        let swept = store.sweep(Instant::now());
        if swept > 0 {
            tracing::info!(swept, "forgot abandoned sessions");
        }
    }
}
