//! The sessions being played. They live in memory; [`crate::save`] keeps a copy for a restart.

use std::collections::HashMap;
use std::collections::hash_map::Entry;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Instant;

use rand::seq::IndexedRandom;
use serde_json::Value;

use crate::protocol::{JoinError, Ticket};
use crate::session::Session;

const MAX_SESSIONS: usize = 1_000;
const CODE_LENGTH: usize = 6;
/// Read aloud and typed by hand: nothing that looks like something else (0/O, 1/I/L, 2/Z, 5/S).
const ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRTUVWXY346789";

#[derive(Default)]
pub struct Store {
    sessions: RwLock<HashMap<String, Arc<Session>>>,
}

impl Store {
    /// Opens a session and seats its host.
    pub fn open(&self, name: &str) -> Result<Ticket, JoinError> {
        let mut sessions = self
            .sessions
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        if sessions.len() >= MAX_SESSIONS {
            return Err(JoinError::ServerFull);
        }
        loop {
            let code = new_code();
            if let Entry::Vacant(slot) = sessions.entry(code.clone()) {
                let session = Session::new(code);
                let ticket = session.join(name)?;
                slot.insert(Arc::new(session));
                return Ok(ticket);
            }
        }
    }

    pub fn get(&self, code: &str) -> Option<Arc<Session>> {
        self.sessions
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&code.to_ascii_uppercase())
            .cloned()
    }

    pub fn len(&self) -> usize {
        self.sessions
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// Every session as it stands, for [`Store::restore`] to take back after a restart.
    pub fn save(&self) -> serde_json::Result<Vec<u8>> {
        let sessions = self.sessions.read().unwrap_or_else(PoisonError::into_inner);
        let saved = sessions
            .iter()
            .map(|(code, session)| Ok((code, session.save()?)))
            .collect::<serde_json::Result<HashMap<_, _>>>()?;
        serde_json::to_vec(&saved)
    }

    /// Takes saved sessions back, and returns how many were lost: another version of the game may
    /// not be able to read them all.
    pub fn restore(&self, saved: &[u8]) -> serde_json::Result<usize> {
        let saved: HashMap<String, Value> = serde_json::from_slice(saved)?;
        let count = saved.len();
        let read = saved.into_iter().filter_map(|(code, state)| {
            let session = Session::restore(code.clone(), state).ok()?;
            Some((code, Arc::new(session)))
        });
        let mut sessions = self
            .sessions
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        let before = sessions.len();
        sessions.extend(read);
        Ok(count - (sessions.len() - before))
    }

    /// Forgets the sessions everybody has left, and returns how many there were.
    pub fn sweep(&self, now: Instant) -> usize {
        let mut sessions = self
            .sessions
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        let before = sessions.len();
        sessions.retain(|_, session| !session.is_stale(now));
        before - sessions.len()
    }
}

fn new_code() -> String {
    let mut rng = rand::rng();
    (0..CODE_LENGTH)
        .map(|_| {
            char::from(
                *ALPHABET
                    .choose(&mut rng)
                    .expect("the alphabet is not empty"),
            )
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::protocol::ClientMessage;
    use crate::session::encode;

    #[test]
    fn a_code_is_found_whatever_its_case() {
        let store = Store::default();
        let ticket = store.open("Ada").unwrap();
        assert_eq!(ticket.code.len(), CODE_LENGTH);
        assert!(store.get(&ticket.code.to_lowercase()).is_some());
        assert!(store.get("NOPE").is_none());
    }

    #[test]
    fn a_refused_name_opens_nothing() {
        let store = Store::default();
        for name in ["", "   ", "a name that is far too long", "a\u{7}b"] {
            assert_eq!(store.open(name).err(), Some(JoinError::BadName));
        }
        assert!(store.is_empty());
    }

    fn start(store: &Store, ticket: &Ticket) {
        let session = store.get(&ticket.code).unwrap();
        session.handle(ticket.seat, ClientMessage::Start).unwrap();
    }

    #[test]
    fn a_restart_gives_every_player_their_seat_and_their_game_back() {
        let before = Store::default();
        let (playing, gathering) = (before.open("Ada").unwrap(), before.open("Bob").unwrap());
        start(&before, &playing);

        let after = Store::default();
        assert_eq!(after.restore(&before.save().unwrap()).unwrap(), 0);
        for ticket in [&playing, &gathering] {
            let attach = |store: &Store| {
                let session = store.get(&ticket.code).expect("the session is back");
                let attached = session
                    .attach(&ticket.token)
                    .expect("the token still works");
                encode(&attached.welcome)
            };
            assert_eq!(attach(&after), attach(&before));
        }
    }

    #[test]
    fn a_restored_session_has_nobody_connected_and_is_not_abandoned_yet() {
        let before = Store::default();
        let ticket = before.open("Ada").unwrap();
        let _connection = before.get(&ticket.code).unwrap().attach(&ticket.token);

        let after = Store::default();
        after.restore(&before.save().unwrap()).unwrap();
        let session = after.get(&ticket.code).expect("the session is back");
        assert!(!session.lobby().players[0].connected);
        assert_eq!(after.sweep(Instant::now()), 0);
    }

    #[test]
    fn a_session_that_cannot_be_read_does_not_cost_the_others() {
        let before = Store::default();
        let (lost, kept) = (before.open("Ada").unwrap(), before.open("Bob").unwrap());
        start(&before, &lost);
        let mut saved: serde_json::Value = serde_json::from_slice(&before.save().unwrap()).unwrap();
        // What a game saved by another version of the rules can look like.
        saved[&lost.code]["game"]["tiles"] = "gone".into();

        let after = Store::default();
        assert_eq!(after.restore(saved.to_string().as_bytes()).unwrap(), 1);
        assert!(after.get(&lost.code).is_none());
        assert!(after.get(&kept.code).is_some());
        assert!(after.restore(b"not a save").is_err());
    }

    #[test]
    fn only_abandoned_sessions_are_swept() {
        let store = Store::default();
        let left = store.open("Ada").unwrap();
        let kept = store.open("Bob").unwrap();
        let _connection = store.get(&kept.code).unwrap().attach(&kept.token).unwrap();
        let later = Instant::now() + Duration::from_secs(24 * 60 * 60);
        assert_eq!(store.sweep(Instant::now()), 0);
        assert_eq!(store.sweep(later), 1);
        assert!(store.get(&left.code).is_none());
        assert!(store.get(&kept.code).is_some());
    }
}
