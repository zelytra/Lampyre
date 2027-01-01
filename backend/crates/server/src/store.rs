//! The sessions being played. They live in memory: a restart ends every game.

use std::collections::HashMap;
use std::collections::hash_map::Entry;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Instant;

use rand::seq::IndexedRandom;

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
        assert!(store.sessions.read().unwrap().is_empty());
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
