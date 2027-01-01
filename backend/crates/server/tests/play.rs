//! Whole journeys through a real server: HTTP to take a seat, WebSocket to play.

use std::sync::Arc;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use lampyre_engine::{Action, Block, Difficulty, GameView, Role};
use lampyre_server::{
    ClientMessage, Hold, JoinError, Lobby, Phase, Refusal, ServerMessage, Store, Ticket, router,
};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

struct Server {
    address: String,
}

impl Server {
    async fn start() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap().to_string();
        tokio::spawn(async move {
            axum::serve(listener, router(Arc::new(Store::default())))
                .await
                .unwrap();
        });
        Self { address }
    }

    /// A bare HTTP exchange: three requests do not justify an HTTP client dependency.
    async fn request(&self, method: &str, path: &str, body: &str) -> (u16, String) {
        let mut stream = TcpStream::connect(&self.address).await.unwrap();
        let request = format!(
            "{method} {path} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\
             Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        );
        stream.write_all(request.as_bytes()).await.unwrap();
        let mut response = String::new();
        stream.read_to_string(&mut response).await.unwrap();
        let status = response[9..12].parse().unwrap();
        let body = response.split_once("\r\n\r\n").unwrap().1.to_owned();
        (status, body)
    }

    async fn open(&self, name: &str) -> Ticket {
        let body = format!(r#"{{"name":"{name}"}}"#);
        let (status, body) = self.request("POST", "/api/sessions", &body).await;
        assert_eq!(status, 201);
        serde_json::from_str(&body).unwrap()
    }

    async fn try_join(&self, code: &str, name: &str) -> Result<Ticket, (u16, JoinError)> {
        let path = format!("/api/sessions/{code}/players");
        let body = format!(r#"{{"name":"{name}"}}"#);
        let (status, body) = self.request("POST", &path, &body).await;
        if status == 201 {
            Ok(serde_json::from_str(&body).unwrap())
        } else {
            Err((status, serde_json::from_str(&body).unwrap()))
        }
    }

    async fn connect(&self, code: &str, token: &str) -> Client {
        let url = format!("ws://{}/api/sessions/{code}/socket", self.address);
        let (socket, _) = connect_async(url).await.unwrap();
        let mut client = Client { socket };
        let token = token.to_owned();
        client.send(ClientMessage::Hello { token }).await;
        client
    }
}

struct Client {
    socket: WebSocketStream<MaybeTlsStream<TcpStream>>,
}

impl Client {
    async fn send(&mut self, message: ClientMessage) {
        self.send_text(serde_json::to_string(&message).unwrap())
            .await;
    }

    async fn send_text(&mut self, text: String) {
        self.socket.send(Message::text(text)).await.unwrap();
    }

    async fn next(&mut self) -> ServerMessage {
        loop {
            let message = timeout(Duration::from_secs(5), self.socket.next())
                .await
                .expect("the server should have answered")
                .expect("the connection should be open")
                .unwrap();
            if let Message::Text(text) = message {
                return serde_json::from_str(&text).unwrap();
            }
        }
    }

    /// Skips messages until `pick` recognizes one.
    async fn until<T>(&mut self, pick: impl Fn(ServerMessage) -> Option<T>) -> T {
        loop {
            if let Some(found) = pick(self.next().await) {
                return found;
            }
        }
    }

    async fn lobby(&mut self, wanted: impl Fn(&Lobby) -> bool) -> Lobby {
        self.until(|message| match message {
            ServerMessage::Lobby { lobby } | ServerMessage::Welcome { lobby, .. }
                if wanted(&lobby) =>
            {
                Some(lobby)
            }
            _ => None,
        })
        .await
    }

    /// Waits for the turn of an explorer: an earlier update may still be on its way.
    async fn turn_of(&mut self, seat: u8) {
        while self.update().await.turn.seat != seat {}
    }

    async fn update(&mut self) -> GameView {
        self.until(|message| match message {
            ServerMessage::Update { view, .. } => Some(view),
            _ => None,
        })
        .await
    }

    async fn refusal(&mut self) -> Refusal {
        self.until(|message| match message {
            ServerMessage::Refused { reason } => Some(reason),
            _ => None,
        })
        .await
    }

    async fn act(&mut self, action: Action) {
        self.send(ClientMessage::Act { action }).await;
    }
}

/// The player whose explorer acts.
fn playing(view: &GameView) -> u8 {
    view.explorers[usize::from(view.turn.seat)].player
}

/// Two connected players in the lobby, host first.
async fn pair(server: &Server) -> (Ticket, Client, Ticket, Client) {
    let ada = server.open("Ada").await;
    let bob = server.try_join(&ada.code, "Bob").await.unwrap();
    let mut a = server.connect(&ada.code, &ada.token).await;
    let mut b = server.connect(&ada.code, &bob.token).await;
    let everyone = |lobby: &Lobby| lobby.players.iter().filter(|p| p.connected).count() == 2;
    a.lobby(everyone).await;
    b.lobby(everyone).await;
    (ada, a, bob, b)
}

#[tokio::test]
async fn an_invited_player_joins_and_both_see_the_same_game() {
    let server = Server::start().await;
    let (ada, mut a, _, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    let (seen_by_a, seen_by_b) = (a.update().await, b.update().await);
    assert_eq!(seen_by_a, seen_by_b);
    assert_eq!(playing(&seen_by_a), ada.seat);

    a.act(Action::EndTurn).await;
    let view = b.update().await;
    assert_eq!(view, a.update().await);
    assert_ne!(playing(&view), ada.seat);
}

#[tokio::test]
async fn nobody_plays_out_of_turn_or_with_a_false_token() {
    let server = Server::start().await;
    let (ada, mut a, _, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    b.update().await;
    b.act(Action::EndTurn).await;
    let block = Block::NotYourTurn;
    assert_eq!(b.refusal().await, Refusal::Rule { block });

    let mut intruder = server.connect(&ada.code, "not-a-token").await;
    assert!(matches!(intruder.next().await, ServerMessage::Gone));
}

#[tokio::test]
async fn tokens_are_never_shown_to_the_others() {
    let server = Server::start().await;
    let (ada, _a, bob, mut b) = pair(&server).await;
    let (_, lobby) = server
        .request("GET", &format!("/api/sessions/{}", ada.code), "")
        .await;
    b.send(ClientMessage::PickRole {
        role: Role::Biologist,
    })
    .await;
    let seen = serde_json::to_string(&b.next().await).unwrap();
    for text in [lobby, seen] {
        assert!(!text.contains(&ada.token) && !text.contains(&bob.token));
    }
}

#[tokio::test]
async fn only_the_host_sets_up_the_session() {
    let server = Server::start().await;
    let (ada, mut a, bob, mut b) = pair(&server).await;
    let difficulty = Difficulty::Ruthless;
    for message in [
        ClientMessage::Start,
        ClientMessage::SetDifficulty { difficulty },
        ClientMessage::Remove { seat: ada.seat },
    ] {
        b.send(message).await;
        assert_eq!(b.refusal().await, Refusal::NotHost);
    }
    a.send(ClientMessage::SetDifficulty { difficulty }).await;
    b.lobby(|lobby| lobby.difficulty == difficulty).await;
    a.send(ClientMessage::Remove { seat: bob.seat }).await;
    b.until(|m| matches!(m, ServerMessage::Gone).then_some(()))
        .await;
}

/// The explorers of everybody, by seat.
fn team(lobby: &Lobby) -> Vec<Vec<Role>> {
    lobby.players.iter().map(|p| p.roles.clone()).collect()
}

#[tokio::test]
async fn a_role_belongs_to_one_player() {
    let server = Server::start().await;
    let (_, _a, bob, mut b) = pair(&server).await;
    let role = Role::ALL[0];
    b.send(ClientMessage::PickRole { role }).await;
    assert_eq!(b.refusal().await, Refusal::RoleTaken);
    let role = Role::Biologist;
    b.send(ClientMessage::PickRole { role }).await;
    b.lobby(|l| {
        l.players
            .iter()
            .any(|p| p.seat == bob.seat && p.roles.contains(&role))
    })
    .await;
}

#[tokio::test]
async fn small_teams_play_several_explorers_each() {
    let server = Server::start().await;
    let ada = server.open("Ada").await;
    let mut a = server.connect(&ada.code, &ada.token).await;
    let mut names = ["Bob", "Cleo", "Dan", "Eve", "Fay"].into_iter();
    for (players, each) in [(1, 4), (2, 2), (3, 2), (4, 1), (5, 1), (6, 1)] {
        let lobby = a.lobby(|lobby| lobby.players.len() == players).await;
        let team = team(&lobby);
        assert!(team.iter().all(|roles| roles.len() == each), "{team:?}");
        let mut roles = team.concat();
        roles.sort_unstable();
        roles.dedup();
        assert_eq!(roles.len(), players * each, "no role twice");
        if let Some(name) = names.next() {
            server.try_join(&ada.code, name).await.unwrap();
        }
    }
    a.send(ClientMessage::Remove { seat: 5 }).await;
    a.send(ClientMessage::Remove { seat: 4 }).await;
    a.send(ClientMessage::Remove { seat: 3 }).await;
    let lobby = a.lobby(|lobby| lobby.players.len() == 3).await;
    assert!(team(&lobby).iter().all(|roles| roles.len() == 2));
}

#[tokio::test]
async fn alone_one_plays_four_to_six_explorers() {
    let server = Server::start().await;
    let ada = server.open("Ada").await;
    let mut a = server.connect(&ada.code, &ada.token).await;
    let lobby = a.lobby(|_| true).await;
    assert_eq!((lobby.roles_each.min, lobby.roles_each.max), (4, 6));
    let [free, other] = [Role::Rescuer, Role::Biologist];
    let has = |lobby: &Lobby, role| team(lobby)[0].contains(&role);
    for role in [free, other] {
        assert!(!has(&lobby, role));
        a.send(ClientMessage::PickRole { role }).await;
        a.lobby(|lobby| has(lobby, role)).await;
    }
    let dropped = [Role::Guide, Role::Geologist];
    for role in dropped {
        a.send(ClientMessage::PickRole { role }).await;
        a.lobby(|lobby| !has(lobby, role)).await;
    }
    // Four are needed: one more cannot go.
    a.send(ClientMessage::PickRole { role: free }).await;
    assert_eq!(a.refusal().await, Refusal::Impossible);
    a.send(ClientMessage::Start).await;
    let view = a.update().await;
    assert_eq!(view.explorers.len(), 4);
    assert!(view.explorers.iter().all(|e| e.player == ada.seat));
}

#[tokio::test]
async fn picking_a_role_replaces_the_one_picked_first() {
    let server = Server::start().await;
    let (_, mut a, _, _b) = pair(&server).await;
    let role = Role::Biologist;
    a.send(ClientMessage::PickRole { role }).await;
    let lobby = a.lobby(|lobby| team(lobby)[0].contains(&role)).await;
    assert_eq!(team(&lobby)[0], [Role::Geologist, Role::Biologist]);
}

#[tokio::test]
async fn players_take_turns_before_their_second_explorer() {
    let server = Server::start().await;
    let (ada, mut a, bob, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    let view = a.update().await;
    let players: Vec<u8> = view.explorers.iter().map(|e| e.player).collect();
    assert_eq!(players, [ada.seat, bob.seat, ada.seat, bob.seat]);
    for turn in 0..2 {
        if turn > 0 {
            a.turn_of(2 * turn).await;
        }
        a.act(Action::EndTurn).await;
        b.turn_of(2 * turn + 1).await;
        b.act(Action::EndTurn).await;
    }
    b.update().await;
}

#[tokio::test]
async fn the_host_leaving_hands_the_session_over() {
    let server = Server::start().await;
    let (_, mut a, bob, mut b) = pair(&server).await;
    a.send(ClientMessage::Leave).await;
    let lobby = b.lobby(|lobby| lobby.players.len() == 1).await;
    assert_eq!(lobby.host, bob.seat);
}

#[tokio::test]
async fn a_player_who_comes_back_finds_the_game_as_it_is() {
    let server = Server::start().await;
    let (ada, mut a, _, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    a.act(Action::Explore).await;
    a.update().await;
    let before = a.update().await;
    drop(a);
    b.lobby(|l| l.players.iter().any(|p| p.seat == ada.seat && !p.connected))
        .await;
    let mut back = server.connect(&ada.code, &ada.token).await;
    let ServerMessage::Welcome { seat, game, .. } = back.next().await else {
        panic!("a known token is welcome");
    };
    assert_eq!(seat, ada.seat);
    assert_eq!(game, Some(before));
}

#[tokio::test]
async fn the_turn_of_an_absent_player_can_be_skipped_and_only_theirs() {
    let server = Server::start().await;
    let (ada, mut a, bob, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    b.update().await;
    b.send(ClientMessage::SkipAbsent).await;
    assert_eq!(b.refusal().await, Refusal::NotAbsent);
    // Leaves with a room in hand: skipping has to put it down first.
    a.act(Action::Explore).await;
    b.update().await;
    drop(a);
    b.lobby(|l| l.players.iter().any(|p| p.seat == ada.seat && !p.connected))
        .await;
    b.send(ClientMessage::SkipAbsent).await;
    let view = b.update().await;
    assert_eq!(playing(&view), bob.seat);
    assert_eq!(view.tiles.len(), 2);
}

#[tokio::test]
async fn everybody_sees_where_the_room_in_hand_is_held() {
    let server = Server::start().await;
    let (_, mut a, _, mut b) = pair(&server).await;
    a.send(ClientMessage::Start).await;
    a.act(Action::Explore).await;
    let view = a
        .until(|message| match message {
            ServerMessage::Update { view, .. } if view.pending.is_some() => Some(view),
            _ => None,
        })
        .await;
    let spot = &view.pending.unwrap().offers[0].spots[1];
    let hold = Hold {
        offer: 0,
        at: spot.at,
        rotation: spot.rotations[0],
    };
    a.send(ClientMessage::Hold { hold }).await;
    let seen = b
        .until(|message| match message {
            ServerMessage::Held { hold } => Some(hold),
            _ => None,
        })
        .await;
    assert_eq!(seen, hold);

    b.send(ClientMessage::Hold { hold }).await;
    let block = Block::NotYourTurn;
    assert_eq!(b.refusal().await, Refusal::Rule { block });
    let hold = Hold {
        rotation: 9,
        ..hold
    };
    a.send(ClientMessage::Hold { hold }).await;
    assert_eq!(a.refusal().await, Refusal::Impossible);
}

#[tokio::test]
async fn joining_is_refused_with_a_reason() {
    let server = Server::start().await;
    let unknown = server.try_join("NOPE99", "Bob").await;
    assert_eq!(unknown.unwrap_err(), (404, JoinError::UnknownSession));

    let ada = server.open("Ada").await;
    let blank = server.try_join(&ada.code, "  ").await;
    assert_eq!(blank.unwrap_err(), (400, JoinError::BadName));
    for name in ["B", "C", "D", "E", "F"] {
        server.try_join(&ada.code, name).await.unwrap();
    }
    let seventh = server.try_join(&ada.code, "G").await;
    assert_eq!(seventh.unwrap_err(), (409, JoinError::SessionFull));

    let solo = server.open("Solo").await;
    let mut player = server.connect(&solo.code, &solo.token).await;
    player.send(ClientMessage::Start).await;
    player.lobby(|lobby| lobby.phase == Phase::Playing).await;
    let late = server.try_join(&solo.code, "Late").await;
    assert_eq!(late.unwrap_err(), (409, JoinError::GameRunning));
}

#[tokio::test]
async fn nonsense_is_refused_without_dropping_the_player() {
    let server = Server::start().await;
    let (_, mut a, _, _b) = pair(&server).await;
    a.send_text("{\"type\":\"cheat\"}".into()).await;
    assert_eq!(a.refusal().await, Refusal::Malformed);
    a.act(Action::EndTurn).await;
    assert_eq!(a.refusal().await, Refusal::WrongPhase);
}

/// A whole solo game over the wire, by following the advice, then a second one.
#[tokio::test]
async fn a_game_is_played_to_its_end_and_started_again() {
    let server = Server::start().await;
    let ticket = server.open("Solo").await;
    let mut player = server.connect(&ticket.code, &ticket.token).await;
    player.send(ClientMessage::Start).await;
    let mut view = player.update().await;
    while let Some(advice) = view.advice {
        player.act(advice.action).await;
        view = player.update().await;
    }
    assert!(view.outcome.is_some());
    player.lobby(|lobby| lobby.phase == Phase::Finished).await;
    player.send(ClientMessage::PlayAgain).await;
    player.lobby(|lobby| lobby.phase == Phase::Gathering).await;
}
