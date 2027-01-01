//! HTTP and WebSocket front of the game.

mod protocol;
pub mod save;
mod session;
mod socket;
mod store;

use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, Path, State, WebSocketUpgrade};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};

pub use protocol::{
    ClientMessage, Hold, JoinError, JoinRequest, Lobby, Phase, Player, Refusal, ServerMessage,
    Ticket,
};
pub use store::Store;

pub fn router(store: Arc<Store>) -> Router {
    Router::new()
        // Outside `/api`: probes reach it, the public route does not.
        .route("/health", get(|| async { "ok" }))
        .route("/api/sessions", post(open))
        .route("/api/sessions/{code}", get(look))
        .route("/api/sessions/{code}/players", post(join))
        .route("/api/sessions/{code}/socket", get(connect))
        .layer(DefaultBodyLimit::max(socket::MAX_MESSAGE))
        .with_state(store)
}

impl IntoResponse for JoinError {
    fn into_response(self) -> Response {
        let status = match self {
            JoinError::BadName => StatusCode::BAD_REQUEST,
            JoinError::UnknownSession => StatusCode::NOT_FOUND,
            JoinError::SessionFull | JoinError::GameRunning => StatusCode::CONFLICT,
            JoinError::ServerFull => StatusCode::SERVICE_UNAVAILABLE,
        };
        (status, Json(self)).into_response()
    }
}

async fn open(
    State(store): State<Arc<Store>>,
    Json(request): Json<JoinRequest>,
) -> Result<(StatusCode, Json<Ticket>), JoinError> {
    let ticket = store.open(&request.name)?;
    Ok((StatusCode::CREATED, Json(ticket)))
}

async fn look(
    State(store): State<Arc<Store>>,
    Path(code): Path<String>,
) -> Result<Json<Lobby>, JoinError> {
    let session = store.get(&code).ok_or(JoinError::UnknownSession)?;
    Ok(Json(session.lobby()))
}

async fn join(
    State(store): State<Arc<Store>>,
    Path(code): Path<String>,
    Json(request): Json<JoinRequest>,
) -> Result<(StatusCode, Json<Ticket>), JoinError> {
    let session = store.get(&code).ok_or(JoinError::UnknownSession)?;
    let ticket = session.join(&request.name)?;
    Ok((StatusCode::CREATED, Json(ticket)))
}

async fn connect(
    State(store): State<Arc<Store>>,
    Path(code): Path<String>,
    upgrade: WebSocketUpgrade,
) -> Result<Response, JoinError> {
    let session = store.get(&code).ok_or(JoinError::UnknownSession)?;
    Ok(upgrade
        .max_message_size(socket::MAX_MESSAGE)
        .on_upgrade(move |socket| socket::serve(socket, session)))
}
