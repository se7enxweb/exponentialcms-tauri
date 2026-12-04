//! A TEMPLATE of the Tauri command behind @exponentialcms/tauri. Copy it into your app's src-tauri/src/, set the
//! constants, and register it. It is not compiled in this package's CI: test it in your app.
//!
//! What it does:
//! - accepts only requests to ALLOWED_ORIGIN + ALLOWED_PATH (https, no user info, no fragment), GET or POST;
//! - forwards only an allow-list of headers (never Authorization or Cookie from the web view);
//! - adds the API key from the OS keyring (keyring crate) as `Authorization: Bearer ...`; without a stored key the
//!   request runs anonymously;
//! - limits the size of the request body and of the answer, sets a timeout and follows no redirects;
//! - returns { status, headers, body } with only the headers the client reads.
//!
//! Cargo.toml of your src-tauri:
//!
//!   [dependencies]
//!   tauri = { version = "2", features = [] }
//!   serde = { version = "1", features = ["derive"] }
//!   reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
//!   keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
//!
//! main.rs / lib.rs:
//!
//!   mod exponential_request;
//!   tauri::Builder::default()
//!       .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
//!       .run(tauri::generate_context!())
//!       .expect("error while running tauri application");
//!
//! Store the key once, e.g. from a settings dialog command of yours:
//!
//!   keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)?.set_password("expk_...")?;

use std::collections::HashMap;
use std::time::Duration;

use serde::{Deserialize, Serialize};

/// The site the app may talk to: scheme, host and port exactly as the web view's client is configured.
const ALLOWED_ORIGIN: &str = "https://www.example.com";
/// The only path the command forwards to.
const ALLOWED_PATH: &str = "/api/graphql";
/// Where the API key lives in the OS keyring.
const KEYRING_SERVICE: &str = "com.example.app.exponential";
const KEYRING_USER: &str = "api-key";
/// The largest request body (a GraphQL document with its variables).
const MAX_REQUEST_BYTES: usize = 256 * 1024;
/// The largest answer read from the site.
const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;
/// How long one request may take.
const TIMEOUT: Duration = Duration::from_secs(30);

/// Request headers the web view may set (lower case). Anything else is dropped.
const REQUEST_HEADERS: &[&str] = &["accept", "accept-language", "content-type", "x-siteaccess", "last-event-id"];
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

/// Checks the address: the configured origin and path, nothing else.
fn check_url(raw: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(raw).map_err(|_| "exponential: the address cannot be parsed".to_string())?;
    let allowed = reqwest::Url::parse(ALLOWED_ORIGIN).map_err(|_| "exponential: ALLOWED_ORIGIN is not an address".to_string())?;
    // the origin is scheme, host and port: http://, another host or another port are all refused
    if url.origin() != allowed.origin() {
        return Err("exponential: this origin is not allowed".into());
    }
    if !url.username().is_empty() || url.password().is_some() || url.fragment().is_some() {
        return Err("exponential: the address may not carry user info or a fragment".into());
    }
    if url.path() != ALLOWED_PATH {
        return Err("exponential: only the GraphQL end point is allowed".into());
    }
    Ok(url)
}

/// The API key from the OS keyring, or None when none is stored.
fn api_key() -> Result<Option<String>, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|_| "exponential: the keyring cannot be opened".to_string())?;
    match entry.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("exponential: the key cannot be read from the keyring".into()),
    }
}

#[tauri::command]
pub async fn exponential_request(request: ExponentialRequest) -> Result<ExponentialResponse, String> {
    let url = check_url(&request.url)?;
    let method = match request.method.as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        _ => return Err("exponential: only GET and POST are allowed".into()),
    };
    // the GET form of a query carries it in the query string: limit that as well
    if url.as_str().len() > MAX_REQUEST_BYTES {
        return Err("exponential: the address is too long".into());
    }
    let body = request.body.unwrap_or_default();
    if body.len() > MAX_REQUEST_BYTES {
        return Err("exponential: the request is too large".into());
    }

    let http = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "exponential: the HTTP client cannot be built".to_string())?;
    let mut builder = http.request(method.clone(), url);
    for (name, value) in &request.headers {
        let lower = name.to_ascii_lowercase();
        if REQUEST_HEADERS.contains(&lower.as_str()) {
            builder = builder.header(lower, value);
        }
    }
    if let Some(key) = api_key()? {
        builder = builder.header("authorization", format!("Bearer {key}"));
    }
    if method == reqwest::Method::POST {
        builder = builder.body(body);
    }

    // errors are reported without the request, so no header (and no key) ends up in a message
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
