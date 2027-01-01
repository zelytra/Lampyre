//! One browser connection.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::ws::{Message, WebSocket};
use tokio::sync::broadcast::error::RecvError;
use tokio::time::{MissedTickBehavior, interval, timeout};

use crate::protocol::{ClientMessage, Refusal, ServerMessage};
use crate::session::{Attached, Session, Signal, encode};

/// The longest legitimate message is a few dozen bytes.
pub const MAX_MESSAGE: usize = 4 * 1024;
const HELLO_TIMEOUT: Duration = Duration::from_secs(10);
/// Shorter than the minute after which reverse proxies cut a silent connection.
const PING_EVERY: Duration = Duration::from_secs(20);

pub async fn serve(mut socket: WebSocket, session: Arc<Session>) {
    let Ok(Some(token)) = timeout(HELLO_TIMEOUT, read_hello(&mut socket)).await else {
        return;
    };
    let Some(attached) = session.attach(&token) else {
        let _ = send(&mut socket, &ServerMessage::Gone).await;
        return;
    };
    let seat = attached.seat;
    // The connection may end anywhere inside; the seat is freed in this one place.
    let _ = relay(&mut socket, &session, attached).await;
    session.detach(seat);
}

async fn read_hello(socket: &mut WebSocket) -> Option<String> {
    let Message::Text(text) = socket.recv().await?.ok()? else {
        return None;
    };
    match serde_json::from_str(&text) {
        Ok(ClientMessage::Hello { token }) => Some(token),
        _ => None,
    }
}

async fn relay(
    socket: &mut WebSocket,
    session: &Session,
    attached: Attached,
) -> Result<(), axum::Error> {
    let Attached {
        seat,
        welcome,
        mut signals,
    } = attached;
    send(socket, &welcome).await?;

    let mut ping = interval(PING_EVERY);
    ping.set_missed_tick_behavior(MissedTickBehavior::Delay);
    // A browser answers pings by itself: one that has been silent since the last ping is gone.
    let mut heard = true;
    loop {
        tokio::select! {
            _ = ping.tick() => {
                if !std::mem::take(&mut heard) {
                    return Ok(());
                }
                socket.send(Message::Ping(Default::default())).await?;
            }
            incoming = socket.recv() => {
                let Some(message) = incoming else { return Ok(()) };
                heard = true;
                match message? {
                    Message::Text(text) => {
                        let result = serde_json::from_str(&text)
                            .map_err(|_| Refusal::Malformed)
                            .and_then(|message| session.handle(seat, message));
                        if let Err(reason) = result {
                            send(socket, &ServerMessage::Refused { reason }).await?;
                        }
                    }
                    Message::Close(_) => return Ok(()),
                    Message::Binary(_) | Message::Ping(_) | Message::Pong(_) => {}
                }
            }
            signal = signals.recv() => match signal {
                Ok(Signal::Everyone(text)) => {
                    socket.send(Message::Text(text.as_ref().into())).await?;
                }
                Ok(Signal::Removed(gone)) if gone == seat => {
                    return send(socket, &ServerMessage::Gone).await;
                }
                Ok(Signal::Removed(_)) => {}
                // Too far behind to catch up message by message.
                Err(RecvError::Lagged(_)) => send(socket, &session.snapshot(seat)).await?,
                Err(RecvError::Closed) => return Ok(()),
            }
        }
    }
}

async fn send(socket: &mut WebSocket, message: &ServerMessage) -> Result<(), axum::Error> {
    let text = encode(message);
    socket.send(Message::Text(text.as_ref().into())).await
}
