# Key storage (deep dive)

**What this is.** Where the API key lives in a Tauri app, how it gets there, how the command reads it, and how to
rotate or remove it. **When to use it.** Building the settings screen, an installer, or planning key rotation.

Quick example, a settings command that stores a key and makes the running app use it:

```rust
#[tauri::command]
fn save_exponential_key(state: tauri::State<'_, exponential_request::ExponentialKey>, key: String) -> Result<(), String> {
    if !key.starts_with("expk_") { return Err("not an Exponential key".into()); }
    keyring::Entry::new("com.example.app.exponential", "api-key").map_err(|e| e.to_string())?
        .set_password(&key).map_err(|e| e.to_string())?;
    *state.0.lock().map_err(|_| "poisoned".to_string())? = Some(Some(key));
    Ok(())
}
```

## Where it lives

| Platform | Store (through the `keyring` crate) |
|---|---|
| macOS | the login keychain |
| Windows | the Credential Manager |
| Linux | the Secret Service (GNOME Keyring, KWallet) |

The entry is `KEYRING_SERVICE` / `KEYRING_USER`. Use your app's identifier as the service, so two apps never share a
key.

## How the command reads it

On the first request of a run, on a blocking thread; afterwards from managed state. So:

| Situation | Result |
|---|---|
| a key is stored | `Authorization: Bearer <key>` on every request |
| no entry | requests run anonymously (the role *Anonymous* of the siteaccess) |
| the keyring cannot be opened or read | every request fails ("the keyring cannot be opened", "the key cannot be read") |
| a new key stored by a command that updates the state | used from the next request |
| a new key stored by another program | used after the app restarts |

## Which key

- A personal API key of a user whose roles only read, with the scope `graphql:read`: the default case.
- Limit it to the siteaccesses the app reads (`exp:graphql:keys --key-siteaccess`).
- A key with `graphql:write` only if the app must write, together with `READ_ONLY = false` and a web view without
  remote content.
- One key per installation (per user of the app) is better than one key baked into every copy: you can revoke one
  without breaking all.

## Getting it onto the machine

| Way | When |
|---|---|
| a settings screen calling a `save_exponential_key` command | the user pastes a key from the site's API access page |
| an installer or provisioning script writing the keyring entry | managed desktops |
| no key at all | public content only |

Grant the settings command only to the settings window, never to a window that shows content.

## Rotating and removing

1. Make a new key on the site.
2. Store it (settings command, or provisioning).
3. Revoke the old key on the site.

To remove: delete the keyring entry and set the state to `Some(None)`:

```rust
#[tauri::command]
fn forget_exponential_key(state: tauri::State<'_, exponential_request::ExponentialKey>) -> Result<(), String> {
    match keyring::Entry::new("com.example.app.exponential", "api-key").map_err(|e| e.to_string())?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => {}
        Err(e) => return Err(e.to_string()),
    }
    *state.0.lock().map_err(|_| "poisoned".to_string())? = Some(None);
    Ok(())
}
```

## Never

- return the key to the web view, log it, or put it in an error message;
- write it to a file next to the app, `tauri.conf.json`, or an environment variable;
- ship one shared key inside the app bundle.
