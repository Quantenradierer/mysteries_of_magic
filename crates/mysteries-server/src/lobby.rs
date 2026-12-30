//! The lobby (T-053, architecture §7): accounts with a display name, a password and a token (T-834a;
//! only salted password hashes and token hashes are kept), open games with their options, seat claims that return a seat token, and the start of a
//! game once every human seat is claimed. An open game has no actor and no seat tokens until it
//! starts; then it is an ordinary server game (`Server::spawn_into`).

use std::collections::BTreeMap;

use axum::extract::{Path, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{post, put};
use axum::{Json, Router};
use mysteries_persist::{GameSetup, TurnMode};
use mysteries_session::ControllerKind;
use mysteries_std::ids::SeatId;
use serde::{Deserialize, Serialize};

use crate::auth::{self, PasswordHash, SeatHash, MIN_PASSWORD_LEN};
use crate::{
    new_token, CreateError, CreateGame, ModRef, SeatSpec, SeatToken, Server, REGISTRY_LOCK,
};

/// Default base ruleset for new lobby games (LP-01, T-126e): Core (`data/core-content`).
pub const DEFAULT_RULESET: &str = "core-content";

fn default_ruleset() -> String {
    DEFAULT_RULESET.into()
}

/// A lobby seat: a human, claimed by an account, or an AI.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LobbyKind {
    Human,
    Ai,
}

/// How battles between two human sides are resolved (T-051, T-093a). Stored with the open game;
/// the battle rules that read it come with those tickets. `PauseInvolved` when left out.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BattlePolicy {
    #[default]
    PauseInvolved,
    /// As `PauseInvolved`, but the defender may take quick combat; 20 s, or an AI defender, means
    /// quick combat (T-093a).
    DefenderChoice,
    /// Simultaneous until two wizards' movement reaches overlap, then the pair alternates (T-050a).
    UntilContact,
    /// A battle is declared and queued; battles resolve once every seat is ready (T-051a).
    BetweenTurns,
}

/// `POST /lobby/games`: an open game's options. `seats` lists the wizards in seat order, two to
/// fourteen; the map size is `setup`'s width and height.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct OpenGame {
    pub setup: GameSetup,
    pub seats: Vec<LobbyKind>,
    #[serde(default)]
    pub turn: TurnMode,
    #[serde(default)]
    pub battle_policy: BattlePolicy,
    /// Strategic Combat Only for this game, set by the host (architecture §17). Stored with the
    /// open game; the rule that reads it is `SetOption` in the core (WLD-08).
    #[serde(default)]
    pub strategic_combat_only: bool,
    /// Base ruleset ID for the game (LP-01, T-126e). Defaults to `core-content`.
    #[serde(default = "default_ruleset")]
    pub ruleset: String,
    /// Additional mod bundles the game runs under, in load order (T-122).
    #[serde(default)]
    pub mods: Vec<ModRef>,
    /// Core node power percentage (SET-05: 50, 100, or 150). Defaults to 100.
    #[serde(default)]
    pub node_power: Option<i64>,
    /// Automatically initialize wizards, starting gold, and capitals on start (T-899).
    #[serde(default)]
    pub auto_setup: bool,
    /// Optional premade wizard preset IDs per active seat (or `"none"` for a bare wizard, T-955).
    #[serde(default)]
    pub wizards: Vec<String>,
}

/// An account: a display name and the token that proves it. The copy the registry keeps (and
/// saves) holds the token's hash; the raw token is only in the response that issues it (T-834a).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Account {
    pub id: u64,
    pub name: String,
    pub token: String,
}

/// What a login checks: the account and its salted password hash (T-834a).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub(crate) struct Login {
    id: u64,
    password: PasswordHash,
}

/// One seat of an open game, as the lobby list shows it.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct LobbySeat {
    pub seat: u32,
    pub kind: LobbyKind,
    pub claimed: bool,
}

/// One open game, as `GET /lobby/games` lists it.
#[derive(Clone, Debug, Serialize)]
pub struct OpenRow {
    pub game: u64,
    pub host: String,
    pub wizards: usize,
    pub width: u16,
    pub height: u16,
    pub turn: TurnMode,
    pub battle_policy: BattlePolicy,
    pub strategic_combat_only: bool,
    pub ruleset: String,
    pub seats: Vec<LobbySeat>,
}

/// An open game in the registry: its host, its options, and each claimed human seat's token.
#[derive(Clone, Serialize, Deserialize)]
pub(crate) struct Open {
    host: Account,
    options: OpenGame,
    claims: BTreeMap<SeatId, SeatHash>,
    #[serde(default)]
    claim_accounts: BTreeMap<SeatId, u64>,
}

impl Open {
    /// The `CreateGame` this open game starts as: every option the host set, unchanged (T-806).
    pub(crate) fn create_request(&self) -> CreateGame {
        let specs = self
            .options
            .seats
            .iter()
            .enumerate()
            .map(|(i, kind)| SeatSpec {
                seat: SeatId(i as u32),
                kind: match kind {
                    LobbyKind::Human => ControllerKind::Remote,
                    LobbyKind::Ai => ControllerKind::Ai,
                },
            })
            .collect();
        CreateGame {
            setup: self.options.setup.clone(),
            seats: specs,
            turn: self.options.turn,
            mods: self.options.mods.clone(),
            ruleset: self.options.ruleset.clone(),
            battle_policy: self.options.battle_policy,
            strategic_combat_only: self.options.strategic_combat_only,
            node_power: self.options.node_power,
            auto_setup: self.options.auto_setup,
            wizards: self.options.wizards.clone(),
            custom_wizards: Vec::new(),
        }
    }

    fn row(&self, game: u64) -> OpenRow {
        OpenRow {
            game,
            host: self.host.name.clone(),
            wizards: self.options.seats.len(),
            width: self.options.setup.width,
            height: self.options.setup.height,
            turn: self.options.turn,
            battle_policy: self.options.battle_policy,
            strategic_combat_only: self.options.strategic_combat_only,
            ruleset: self.options.ruleset.clone(),
            seats: self
                .options
                .seats
                .iter()
                .enumerate()
                .map(|(i, kind)| {
                    let seat = SeatId(i as u32);
                    LobbySeat {
                        seat: seat.0,
                        kind: *kind,
                        claimed: self.claims.contains_key(&seat),
                    }
                })
                .collect(),
        }
    }
}

/// Why a lobby request was refused. Each maps to an HTTP status.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LobbyError {
    /// The bearer token is not an account's.
    Unauthorized,
    /// Only the host may do this.
    Forbidden,
    /// No open game has this ID (a started game is not open).
    NotFound,
    /// The seat is taken.
    Conflict(&'static str),
    /// The request is malformed, or the game cannot be built.
    Bad(String),
}

impl IntoResponse for LobbyError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                "unknown account token".to_string(),
            ),
            Self::Forbidden => (
                StatusCode::FORBIDDEN,
                "only the host may do that".to_string(),
            ),
            Self::NotFound => (
                StatusCode::NOT_FOUND,
                "no open game has this ID".to_string(),
            ),
            Self::Conflict(message) => (StatusCode::CONFLICT, message.to_string()),
            Self::Bad(message) => (StatusCode::BAD_REQUEST, message),
        };
        (status, message).into_response()
    }
}

impl Server {
    /// A new account. Its token is what the account presents to open, claim and set options. The
    /// name is unique; the password is stored salted and hashed (T-834a).
    pub fn create_account(&self, name: &str, password: &str) -> Result<Account, LobbyError> {
        if password.chars().count() < MIN_PASSWORD_LEN {
            return Err(LobbyError::Bad(format!(
                "the password needs at least {MIN_PASSWORD_LEN} characters"
            )));
        }
        // The slow hash runs before the registry lock is taken.
        let password = PasswordHash::new(password);
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        if registry.logins.contains_key(name) {
            return Err(LobbyError::Conflict("the name is taken"));
        }
        registry.next_id += 1;
        let id = registry.next_id;
        registry.logins.insert(name.into(), Login { id, password });
        let account = Self::issue(&mut registry, id, name);
        self.save_lobby(&registry);
        Ok(account)
    }

    /// Checks a name and password and issues a new token for the account; its old token stops
    /// working (T-834a).
    pub fn login(&self, name: &str, password: &str) -> Result<Account, LobbyError> {
        let found = {
            let registry = self.games.lock().expect(REGISTRY_LOCK);
            registry.logins.get(name).cloned()
        };
        // An unknown name costs a hash too, so the answer does not tell names apart by time.
        let verified = match &found {
            Some(login) => login.password.verify(password),
            None => {
                let _ = PasswordHash::new(password).verify(password);
                false
            }
        };
        let (true, Some(login)) = (verified, found) else {
            return Err(LobbyError::Unauthorized);
        };
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        registry.accounts.retain(|_, a| a.id != login.id);
        let account = Self::issue(&mut registry, login.id, name);
        self.save_lobby(&registry);
        Ok(account)
    }

    /// Registers a fresh token for an account; the registry keeps its hash, the result its raw form.
    fn issue(registry: &mut crate::Registry, id: u64, name: &str) -> Account {
        let token = new_token();
        registry.accounts.insert(
            auth::hash_token(&token),
            Account {
                id,
                name: name.into(),
                token: auth::hash_token(&token),
            },
        );
        Account {
            id,
            name: name.into(),
            token,
        }
    }

    /// Opens a game for the host account. Its seats are claimed over the lobby; it starts once
    /// every human seat is claimed.
    pub fn open_game(&self, host_token: &str, mut options: OpenGame) -> Result<u64, LobbyError> {
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        let host = registry
            .accounts
            .get(&auth::hash_token(host_token))
            .cloned()
            .ok_or(LobbyError::Unauthorized)?;
        let wizards = options.seats.len();
        if !(2..=14).contains(&wizards) {
            return Err(LobbyError::Bad(format!(
                "a game has 2 to 14 wizards, not {wizards}"
            )));
        }
        if options.setup.width == 0 || options.setup.height == 0 {
            return Err(LobbyError::Bad(
                "width and height must be above zero".into(),
            ));
        }
        crate::validate_node_power(options.node_power).map_err(LobbyError::Bad)?;
        let Some(new_game) = options.setup.new_game.as_mut() else {
            return Err(LobbyError::Bad("the setup has no new game".into()));
        };
        new_game.seats = wizards as u8;
        registry.next_id += 1;
        let game = registry.next_id;
        registry.open.insert(
            game,
            Open {
                host,
                options,
                claims: BTreeMap::new(),
                claim_accounts: BTreeMap::new(),
            },
        );
        self.save_lobby(&registry);
        Ok(game)
    }

    /// The open games, by ID.
    pub fn list_open(&self) -> Vec<OpenRow> {
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        registry
            .open
            .iter()
            .map(|(game, open)| open.row(*game))
            .collect()
    }

    /// Sets an open game's Strategic Combat Only option. The host only.
    pub fn set_open_strategic_combat_only(
        &self,
        host_token: &str,
        game: u64,
        strategic_combat_only: bool,
    ) -> Result<(), LobbyError> {
        let mut guard = self.games.lock().expect(REGISTRY_LOCK);
        let registry = &mut *guard;
        let account = registry
            .accounts
            .get(&auth::hash_token(host_token))
            .ok_or(LobbyError::Unauthorized)?
            .id;
        let open = registry.open.get_mut(&game).ok_or(LobbyError::NotFound)?;
        if open.host.id != account {
            return Err(LobbyError::Forbidden);
        }
        open.options.strategic_combat_only = strategic_combat_only;
        self.save_lobby(registry);
        Ok(())
    }

    /// Claims a human seat of an open game and returns its seat token. The claim that fills the
    /// last human seat starts the game; if it cannot be built, the claim is refused and the game
    /// stays open.
    pub fn claim_seat(&self, token: &str, game: u64, seat: u32) -> Result<SeatToken, LobbyError> {
        let mut guard = self.games.lock().expect(REGISTRY_LOCK);
        let registry = &mut *guard;
        let account = registry
            .accounts
            .get(&auth::hash_token(token))
            .ok_or(LobbyError::Unauthorized)?
            .id;
        let open = registry.open.get(&game).ok_or(LobbyError::NotFound)?;
        let seat_id = SeatId(seat);
        let kind = usize::try_from(seat)
            .ok()
            .and_then(|i| open.options.seats.get(i))
            .ok_or_else(|| LobbyError::Bad(format!("seat {seat} is not in the game")))?;
        if *kind != LobbyKind::Human {
            return Err(LobbyError::Bad(format!("seat {seat} is an AI seat")));
        }
        if open.claims.contains_key(&seat_id) {
            return Err(LobbyError::Conflict("the seat is already claimed"));
        }
        let claim = SeatToken {
            seat: seat_id,
            token: new_token(),
        };
        let every_human_claimed = open.options.seats.iter().enumerate().all(|(i, kind)| {
            *kind != LobbyKind::Human
                || i == seat as usize
                || open.claims.contains_key(&SeatId(i as u32))
        });
        if !every_human_claimed {
            let open = registry.open.get_mut(&game).expect("the game is open");
            open.claims.insert(seat_id, claim.hashed());
            open.claim_accounts.insert(seat_id, account);
            self.save_lobby(registry);
            return Ok(claim);
        }

        // The last human seat: build the game with every claimed token.
        let mut tokens: Vec<SeatHash> = open.claims.values().cloned().collect();
        tokens.push(claim.hashed());
        let req = open.create_request();
        self.spawn_into(registry, game, req, tokens)
            .map_err(|error: CreateError| LobbyError::Bad(error.to_string()))?;
        registry.open.remove(&game);
        self.save_lobby(registry);
        Ok(claim)
    }

    /// Releases a claimed human seat on an open game (T-831a). Only the account that claimed the
    /// seat or the game's host may unclaim it.
    pub fn unclaim_seat(&self, token: &str, game: u64, seat: u32) -> Result<(), LobbyError> {
        let mut guard = self.games.lock().expect(REGISTRY_LOCK);
        let registry = &mut *guard;
        let account = registry
            .accounts
            .get(&auth::hash_token(token))
            .ok_or(LobbyError::Unauthorized)?
            .id;
        let open = registry.open.get_mut(&game).ok_or(LobbyError::NotFound)?;
        let seat_id = SeatId(seat);
        let in_game = usize::try_from(seat)
            .ok()
            .and_then(|i| open.options.seats.get(i))
            .is_some();
        if !in_game {
            return Err(LobbyError::Bad(format!("seat {seat} is not in the game")));
        }
        if !open.claims.contains_key(&seat_id) {
            return Err(LobbyError::NotFound);
        }
        let claimant = open.claim_accounts.get(&seat_id).copied();
        if claimant != Some(account) && open.host.id != account {
            return Err(LobbyError::Forbidden);
        }
        open.claims.remove(&seat_id);
        open.claim_accounts.remove(&seat_id);
        self.save_lobby(registry);
        Ok(())
    }
}

#[derive(Serialize)]
struct Opened {
    game: u64,
}

#[derive(Deserialize)]
struct AccountBody {
    name: String,
    password: String,
}

#[derive(Deserialize)]
struct OptionsBody {
    strategic_combat_only: bool,
}

/// The `Authorization: Bearer <token>` token; empty when absent, which matches no account.
fn bearer(headers: &HeaderMap) -> &str {
    headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .unwrap_or("")
}

async fn account_route(
    State(server): State<Server>,
    Json(body): Json<AccountBody>,
) -> Result<Response, LobbyError> {
    let name = body.name.trim();
    if name.is_empty() {
        return Err(LobbyError::Bad("a display name is needed".into()));
    }
    let account = server.create_account(name, &body.password)?;
    Ok((StatusCode::CREATED, Json(account)).into_response())
}

async fn login_route(
    State(server): State<Server>,
    Json(body): Json<AccountBody>,
) -> Result<Json<Account>, LobbyError> {
    Ok(Json(server.login(body.name.trim(), &body.password)?))
}

async fn open_route(
    State(server): State<Server>,
    headers: HeaderMap,
    Json(options): Json<OpenGame>,
) -> Result<Response, LobbyError> {
    let game = server.open_game(bearer(&headers), options)?;
    Ok((StatusCode::CREATED, Json(Opened { game })).into_response())
}

async fn list_route(State(server): State<Server>) -> Json<Vec<OpenRow>> {
    Json(server.list_open())
}

async fn options_route(
    State(server): State<Server>,
    headers: HeaderMap,
    Path(game): Path<u64>,
    Json(body): Json<OptionsBody>,
) -> Result<StatusCode, LobbyError> {
    server.set_open_strategic_combat_only(bearer(&headers), game, body.strategic_combat_only)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn claim_route(
    State(server): State<Server>,
    headers: HeaderMap,
    Path((game, seat)): Path<(u64, u32)>,
) -> Result<Json<SeatToken>, LobbyError> {
    Ok(Json(server.claim_seat(bearer(&headers), game, seat)?))
}

async fn unclaim_route(
    State(server): State<Server>,
    headers: HeaderMap,
    Path((game, seat)): Path<(u64, u32)>,
) -> Result<StatusCode, LobbyError> {
    server.unclaim_seat(bearer(&headers), game, seat)?;
    Ok(StatusCode::NO_CONTENT)
}

/// Which origins may call the server from a browser (T-834a). Set with `MYSTERIES_CORS_ORIGINS`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub enum CorsPolicy {
    /// The default: only pages served from this machine (`localhost`, `127.0.0.1`, `[::1]`).
    #[default]
    Local,
    /// Exactly these origins, such as `https://play.example.org`.
    Origins(Vec<String>),
    /// Any origin: only when the operator asks for `*`.
    Any,
}

impl CorsPolicy {
    /// Reads a comma-separated list; `*` alone means any origin, an empty list means local only.
    pub fn parse(list: &str) -> Self {
        let origins: Vec<String> = list
            .split(',')
            .map(|o| o.trim().trim_end_matches('/').to_string())
            .filter(|o| !o.is_empty())
            .collect();
        if origins.iter().any(|o| o == "*") {
            Self::Any
        } else if origins.is_empty() {
            Self::Local
        } else {
            Self::Origins(origins)
        }
    }

    /// The `Access-Control-Allow-Origin` value for a request's `Origin`, or none.
    fn allow(&self, origin: &str) -> Option<String> {
        match self {
            Self::Any => Some("*".into()),
            Self::Origins(list) => list.iter().any(|o| o == origin).then(|| origin.to_string()),
            Self::Local => {
                let host = origin
                    .strip_prefix("http://")
                    .or_else(|| origin.strip_prefix("https://"))?;
                let host = match host.strip_prefix('[') {
                    Some(v6) => v6
                        .split_once(']')
                        .map(|(h, rest)| (format!("[{h}]"), rest))?,
                    None => {
                        let (h, rest) = host.split_at(host.find(':').unwrap_or(host.len()));
                        (h.to_string(), rest)
                    }
                };
                let port_ok = host.1.is_empty()
                    || host
                        .1
                        .strip_prefix(':')
                        .is_some_and(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()));
                (port_ok && matches!(host.0.as_str(), "localhost" | "127.0.0.1" | "[::1]"))
                    .then(|| origin.to_string())
            }
        }
    }
}

/// Lets a page on an allowed origin call the server from a browser (T-053a, T-834a), with the
/// `Authorization` and `Content-Type` headers the lobby uses. A preflight gets an empty answer; a
/// request from any other origin gets no CORS headers, so the browser refuses it.
pub(crate) async fn cors(
    State(policy): State<CorsPolicy>,
    request: Request,
    next: Next,
) -> Response {
    let allowed = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|o| o.to_str().ok())
        .and_then(|o| policy.allow(o));
    let mut response = if request.method() == Method::OPTIONS {
        StatusCode::NO_CONTENT.into_response()
    } else {
        next.run(request).await
    };
    let headers = response.headers_mut();
    headers.append(header::VARY, HeaderValue::from_static("Origin"));
    let Some(allowed) = allowed.and_then(|a| HeaderValue::from_str(&a).ok()) else {
        return response;
    };
    headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, allowed);
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET, POST, PUT, OPTIONS"),
    );
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static("authorization, content-type"),
    );
    response
}

/// The lobby as saved in `MYSTERIES_SERVER_DATA/lobby.json` (T-834a): accounts (token hashes), password
/// logins and open games with their claimed seats' token hashes. Never a raw token or password.
#[derive(Serialize, Deserialize)]
pub(crate) struct LobbyFile {
    next_id: u64,
    accounts: Vec<Account>,
    logins: BTreeMap<String, Login>,
    open: BTreeMap<u64, Open>,
}

impl LobbyFile {
    pub(crate) fn load(
        bytes: &[u8],
        registry: &mut crate::Registry,
    ) -> Result<(), serde_json::Error> {
        let file: Self = serde_json::from_slice(bytes)?;
        registry.next_id = registry.next_id.max(file.next_id);
        registry.accounts = file
            .accounts
            .into_iter()
            .map(|a| (a.token.clone(), a))
            .collect();
        registry.logins = file.logins;
        registry.open = file.open;
        Ok(())
    }
}

impl Server {
    /// Writes accounts and open games to the data directory, if there is one. Called with the
    /// registry lock held after each change, so the file is never behind an answer.
    pub(crate) fn save_lobby(&self, registry: &crate::Registry) {
        let Some(store) = &self.store else { return };
        let file = LobbyFile {
            next_id: registry.next_id,
            accounts: registry.accounts.values().cloned().collect(),
            logins: registry.logins.clone(),
            open: registry.open.clone(),
        };
        let result = serde_json::to_vec(&file)
            .map_err(std::io::Error::other)
            .and_then(|bytes| store.write_lobby(&bytes));
        if let Err(e) = result {
            eprintln!("mysteries-server: the lobby is not saved: {e}");
        }
    }
}

/// The lobby's HTTP routes (merged into `crate::router`).
pub(crate) fn routes(policy: CorsPolicy) -> Router<Server> {
    Router::new()
        .route("/accounts", post(account_route))
        .route("/accounts/login", post(login_route))
        .route("/lobby/games", post(open_route).get(list_route))
        .route("/lobby/games/{id}/options", put(options_route))
        .route("/lobby/games/{id}/seats/{seat}/claim", post(claim_route))
        .route(
            "/lobby/games/{id}/seats/{seat}/unclaim",
            post(unclaim_route),
        )
        .layer(middleware::from_fn_with_state(policy, cors))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open(battle_policy: BattlePolicy, strategic_combat_only: bool, ruleset: &str) -> Open {
        Open {
            host: Account {
                id: 1,
                name: "host".into(),
                token: "t".into(),
            },
            options: OpenGame {
                setup: GameSetup {
                    seed: 1,
                    width: 8,
                    height: 8,
                    debug: false,
                    new_game: None,
                    online: true,
                    turn: TurnMode::Sequential,
                    map_demo: false,
                    script_mods: Vec::new(),
                },
                seats: vec![LobbyKind::Human, LobbyKind::Ai],
                turn: TurnMode::Simultaneous { timer_secs: 30 },
                battle_policy,
                strategic_combat_only,
                ruleset: ruleset.into(),
                mods: Vec::new(),
                node_power: None,
                auto_setup: false,
                wizards: Vec::new(),
            },
            claims: BTreeMap::new(),
            claim_accounts: BTreeMap::new(),
        }
    }

    /// T-806: the game the lobby starts carries every option the host set.
    #[test]
    fn the_started_game_forwards_the_open_games_options() {
        let req = open(BattlePolicy::DefenderChoice, true, "core-content").create_request();
        assert_eq!(req.battle_policy, BattlePolicy::DefenderChoice);
        assert!(req.strategic_combat_only);
        assert_eq!(req.ruleset, "core-content");
        assert_eq!(req.turn, TurnMode::Simultaneous { timer_secs: 30 });
        assert_eq!(req.seats.len(), 2);
        let plain = open(BattlePolicy::PauseInvolved, false, "other").create_request();
        assert_eq!(plain.battle_policy, BattlePolicy::PauseInvolved);
        assert!(!plain.strategic_combat_only);
        assert_eq!(plain.ruleset, "other");
    }
}
