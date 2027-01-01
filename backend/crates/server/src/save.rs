//! The copy of the sessions on disk, so that a restart or a deployment ends no game.

use std::fs::{self, OpenOptions};
use std::io::{self, ErrorKind, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use crate::store::Store;

/// Replaces the copy in one go: a cut in the middle leaves the previous one.
pub fn write(store: &Store, path: &Path) -> io::Result<()> {
    let next = path.with_extension("next");
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        // It holds the seat tokens.
        .mode(0o600)
        .open(&next)?;
    file.write_all(&store.save()?)?;
    file.sync_all()?;
    fs::rename(next, path)
}

/// Takes back the sessions of the copy, if there is one, and returns how many were lost.
pub fn read(store: &Store, path: &Path) -> io::Result<usize> {
    match fs::read(path) {
        Ok(saved) => Ok(store.restore(&saved)?),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn the_copy_is_private_and_replaced_whole() {
        let folder = std::env::temp_dir().join(format!("lampyre-{:x}", rand::random::<u64>()));
        fs::create_dir(&folder).unwrap();
        let path = folder.join("games.json");

        let store = Store::default();
        assert_eq!(read(&store, &path).unwrap(), 0, "no copy yet is fine");
        for name in ["Ada", "Bob"] {
            store.open(name).unwrap();
            write(&store, &path).unwrap();
        }
        let files: Vec<_> = fs::read_dir(&folder).unwrap().collect();
        assert_eq!(files.len(), 1, "{files:?}");
        let mode = fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);

        let after = Store::default();
        assert_eq!(read(&after, &path).unwrap(), 0);
        assert_eq!(after.len(), 2);
        fs::remove_dir_all(folder).unwrap();
    }
}
