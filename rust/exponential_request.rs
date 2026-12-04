//! A TEMPLATE of the Tauri 2 command behind @exponentialcms/tauri. Copy it into your app's src-tauri/src/, set the
//! constants, register it and grant it (see rust/README.md). It is not compiled in this package's CI: build and test
//! it in your app.
//!
//! What it does:
//! - answers only the webviews named in ALLOWED_WEBVIEWS whose page comes from ALLOWED_APP_ORIGINS;
//! - accepts only requests to SITE_ORIGIN + SITE_PATH (no user info, no fragment), GET or POST;
//! - with READ_ONLY (the default) refuses every request that is not a query document it can read (mutations,
//!   subscriptions, persisted queries without their text);
//! - forwards only an allow-list of headers with checked values (never Authorization or Cookie from the web view);
//! - adds the API key from the OS keyring (keyring crate, read once, off the async runtime) as a sensitive
//!   `Authorization: Bearer ...` header; without a stored key the request runs anonymously;
//! - limits the size of the request and of the answer, uses one shared HTTP client with a timeout and no redirects;
//! - returns { status, headers, body } with only the headers the client reads.
//!
//! Anything that runs in an allowed webview (your code, a dependency, an XSS) can call this command, and so use the
//! rights of the key. Use a key with the scope graphql:read only, and keep READ_ONLY on unless the app must write.
//!
//! Cargo.toml of your src-tauri:
//!
//!   [dependencies]
//!   tauri = { version = "2", features = [] }
//!   serde = { version = "1", features = ["derive"] }
//!   serde_json = "1"
//!   reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
//!   keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
//!
//! lib.rs:
//!
//!   mod exponential_request;
//!   tauri::Builder::default()
//!       .manage(exponential_request::ExponentialKey::default())
//!       .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
//!       .run(tauri::generate_context!())
//!       .expect("error while running tauri application");

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use serde::{Deserialize, Serialize};

/// The site the app may talk to: scheme, host and port exactly as the web view's client is configured.
const SITE_ORIGIN: &str = "https://www.example.com";
/// The only path the command forwards to.
const SITE_PATH: &str = "/api/graphql";
/// The webviews (by label) that may call the command.
const ALLOWED_WEBVIEWS: &[&str] = &["main"];
/// The origins the calling webview's page may come from: the bundled app (add a dev server in debug builds only).
const ALLOWED_APP_ORIGINS: &[&str] = &["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"];
/// Refuse everything but query documents. Turn it off only when the app must write, with a key that may write.
const READ_ONLY: bool = true;
/// Where the API key lives in the OS keyring.
const KEYRING_SERVICE: &str = "com.example.app.exponential";
const KEYRING_USER: &str = "api-key";
/// The largest request body or address (a GraphQL document with its variables).
const MAX_REQUEST_BYTES: usize = 256 * 1024;
/// The largest header value the web view may send.
const MAX_HEADER_BYTES: usize = 1024;
/// The largest answer read from the site.
const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;
/// How long one request may take.
const TIMEOUT: Duration = Duration::from_secs(30);

/// Request headers the web view may set (lower case); anything else is dropped. Subscriptions (an event stream) are
/// not supported through this command, so Last-Event-ID is not among them.
const REQUEST_HEADERS: &[&str] = &["accept", "accept-language", "content-type", "x-siteaccess"];
/// Answer headers the client reads (lower case). Anything else (Set-Cookie ...) is dropped.
const RESPONSE_HEADERS: &[&str] = &[
    "content-type",
    "retry-after",
    "request-shield-challenge",
    "x-exponential-cache-tags",
    "x-graphql-cache",
    "x-graphql-schema",
    "x-ratelimit-limit",
    "x-ratelimit-remaining",
    "x-ratelimit-reset",
    "x-request-id",
];

#[derive(Deserialize)]
pub struct ExponentialRequest {
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<String>,
}

#[derive(Serialize)]
pub struct ExponentialResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

/// Managed state: the key, read from the keyring once per run (Some(None): no key stored, requests run anonymously).
/// After storing a new key, set it here too (or restart the app).
#[derive(Default)]
pub struct ExponentialKey(pub Mutex<Option<Option<String>>>);

/// One HTTP client for the whole app (connection pool, TLS sessions), built on first use.
fn http() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    if let Some(client) = CLIENT.get() {
        return Ok(client);
    }
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "exponential: the HTTP client cannot be built".to_string())?;
    Ok(CLIENT.get_or_init(|| client))
}

/// Checks that the calling webview is one of ours and shows one of our pages.
fn check_webview(webview: &tauri::Webview) -> Result<(), String> {
    if !ALLOWED_WEBVIEWS.contains(&webview.label()) {
        return Err("exponential: this webview may not call the command".into());
    }
    let url = webview.url().map_err(|_| "exponential: the address of the webview cannot be read".to_string())?;
    let origin = url.origin().ascii_serialization();
    if !ALLOWED_APP_ORIGINS.contains(&origin.as_str()) {
        return Err("exponential: this page may not call the command".into());
    }
    Ok(())
}

/// Checks the address: the configured origin and path, nothing else.
fn check_url(raw: &str) -> Result<reqwest::Url, String> {
    if raw.len() > MAX_REQUEST_BYTES {
        return Err("exponential: the address is too long".into());
    }
    let url = reqwest::Url::parse(raw).map_err(|_| "exponential: the address cannot be parsed".to_string())?;
    let site = reqwest::Url::parse(SITE_ORIGIN).map_err(|_| "exponential: SITE_ORIGIN is not an address".to_string())?;
    // the origin is scheme, host and port: http://, another host or another port are all refused
    if url.origin() != site.origin() {
        return Err("exponential: this origin is not allowed".into());
    }
    if !url.username().is_empty() || url.password().is_some() || url.fragment().is_some() {
        return Err("exponential: the address may not carry user info or a fragment".into());
    }
    if url.path() != SITE_PATH {
        return Err("exponential: only the GraphQL end point is allowed".into());
    }
    Ok(url)
}

/// Whether a GraphQL document holds queries only. Conservative: the word mutation or subscription anywhere outside
/// braces, strings and comments (an operation, a variable or fragment named so) refuses the document.
fn only_queries(document: &str) -> bool {
    let mut top = String::new();
    let mut depth = 0usize;
    let mut chars = document.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '#' => {
                while let Some(&n) = chars.peek() {
                    if n == '\n' || n == '\r' {
                        break;
                    }
                    chars.next();
                }
            }
            '"' => {
                // a string (a block string is three of them): skip to the closing quote, honouring escapes
                let mut escaped = false;
                for n in chars.by_ref() {
                    if escaped {
                        escaped = false;
                    } else if n == '\\' {
                        escaped = true;
                    } else if n == '"' {
                        break;
                    }
                }
            }
            '{' => {
                depth += 1;
                top.push(' ');
            }
            '}' => {
                depth = depth.saturating_sub(1);
                top.push(' ');
            }
            _ if depth == 0 => top.push(c),
            _ => {}
        }
    }
    !top
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .any(|word| word == "mutation" || word == "subscription")
}

/// The GraphQL document of a request: the query parameter of a GET, the query field of a POST body.
fn document_of(method: &reqwest::Method, url: &reqwest::Url, body: &str) -> Option<String> {
    if method == reqwest::Method::GET {
        return url.query_pairs().find(|(k, _)| k == "query").map(|(_, v)| v.into_owned());
    }
    let value: serde_json::Value = serde_json::from_str(body).ok()?;
    value.get("query")?.as_str().map(str::to_string)
}

/// The allowed headers of the web view, each value checked.
fn forwarded_headers(headers: &HashMap<String, String>) -> Result<HeaderMap, String> {
    let mut out = HeaderMap::new();
    for (name, value) in headers {
        let lower = name.to_ascii_lowercase();
        if !REQUEST_HEADERS.contains(&lower.as_str()) {
            continue;
        }
        if value.len() > MAX_HEADER_BYTES {
            return Err(format!("exponential: the header {lower} is longer than {MAX_HEADER_BYTES} bytes"));
        }
        let header_value = HeaderValue::from_str(value).map_err(|_| format!("exponential: the header {lower} has a value with characters a header may not hold"))?;
        let header_name = HeaderName::from_bytes(lower.as_bytes()).map_err(|_| format!("exponential: {lower} is not a header name"))?;
        out.insert(header_name, header_value);
    }
    Ok(out)
}

/// The API key: read from the keyring off the async runtime on first use, then kept in managed state.
async fn api_key(state: &ExponentialKey) -> Result<Option<String>, String> {
    if let Some(key) = state.0.lock().map_err(|_| "exponential: the key state is poisoned".to_string())?.clone() {
        return Ok(key);
    }
    let key = tauri::async_runtime::spawn_blocking(|| {
        let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|_| "exponential: the keyring cannot be opened".to_string())?;
        match entry.get_password() {
            Ok(key) => Ok(Some(key)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("exponential: the key cannot be read from the keyring".to_string()),
        }
    })
    .await
    .map_err(|_| "exponential: the keyring could not be read".to_string())??;
    *state.0.lock().map_err(|_| "exponential: the key state is poisoned".to_string())? = Some(key.clone());
    Ok(key)
}

#[tauri::command]
pub async fn exponential_request(
    webview: tauri::Webview,
    key_state: tauri::State<'_, ExponentialKey>,
    request: ExponentialRequest,
) -> Result<ExponentialResponse, String> {
    check_webview(&webview)?;
    let url = check_url(&request.url)?;
    let method = match request.method.as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        _ => return Err("exponential: only GET and POST are allowed".into()),
    };
    let body = request.body.unwrap_or_default();
    if body.len() > MAX_REQUEST_BYTES {
        return Err("exponential: the request is too large".into());
    }
    if READ_ONLY {
        match document_of(&method, &url, &body) {
            Some(document) if only_queries(&document) => {}
            Some(_) => return Err("exponential: this app may only read (READ_ONLY); mutations and subscriptions are refused".into()),
            None => return Err("exponential: this app may only read (READ_ONLY); a request without its query text is refused".into()),
        }
    }

    let mut builder = http()?.request(method.clone(), url).headers(forwarded_headers(&request.headers)?);
    if let Some(key) = api_key(&key_state).await? {
        let mut value = HeaderValue::from_str(&format!("Bearer {key}")).map_err(|_| "exponential: the stored key is not a valid header value".to_string())?;
        // sensitive: left out of debug output and of HTTP/2 header compression tables
        value.set_sensitive(true);
        builder = builder.header(reqwest::header::AUTHORIZATION, value);
    }
    if method == reqwest::Method::POST {
        builder = builder.body(body);
    }

    // errors are reported without the request, so no header (and no key) ends up in a message
    // The three transport messages below ("timed out", "cannot be reached", and "was cut off" further down) are the only
    // errors @exponentialcms/tauri retries (TRANSIENT_COMMAND_ERRORS): keep their wording, and never use them for a
    // refusal. Every other Err is reported to the client as a final refusal (403, COMMAND_REFUSED).
    let mut response = builder.send().await.map_err(|e| {
        if e.is_timeout() {
            "exponential: the request timed out".to_string()
        } else {
            "exponential: the site cannot be reached".to_string()
        }
    })?;
    let status = response.status().as_u16();
    let mut headers = HashMap::new();
    for name in RESPONSE_HEADERS {
        if let Some(value) = response.headers().get(*name).and_then(|v| v.to_str().ok()) {
            headers.insert((*name).to_string(), value.to_string());
        }
    }
    if response.content_length().unwrap_or(0) as usize > MAX_RESPONSE_BYTES {
        return Err("exponential: the answer is too large".into());
    }
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "exponential: the answer was cut off".to_string())? {
        if bytes.len() + chunk.len() > MAX_RESPONSE_BYTES {
            return Err("exponential: the answer is too large".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let body = String::from_utf8(bytes).map_err(|_| "exponential: the answer is not UTF-8".to_string())?;
    Ok(ExponentialResponse { status, headers, body })
}
