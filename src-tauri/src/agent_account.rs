//! CLI 供應商（claude / codex）的「訂閱帳號」狀態：有沒有登入、用什麼方式登入、哪個帳號、哪個方案。
//!
//! 這裡只有純解析（輸入是 CLI 的輸出文字與本機設定檔內容），執行 CLI、讀檔都在 `agent.rs`。
//! 只依賴 std / serde_json / base64，slim build 的單元測試也編得到。
//!
//! 設計取捨：
//! - **以 CLI 自己的說法為準**：Claude 用 `claude auth status --json`、Codex 用 `codex login status`。
//!   以前只看憑證檔在不在（`~/.claude/.credentials.json`），但訂閱 token 會過期（`loginEnded`），
//!   檔案還在、CLI 卻已經是登出狀態，面板就會顯示「已登入」而實際每次呼叫都失敗；
//!   macOS 的 Claude 憑證則在 Keychain，根本沒有檔案可看。
//! - **帳號 / 方案只讀本機檔案、不連網**：Claude 的 `~/.claude.json` 有 `oauthAccount`（email、組織、
//!   方案類型），Codex 的 `auth.json` 有 id_token（JWT，payload 帶 email 與 ChatGPT 方案）。
//!   JWT 只解 payload 拿顯示用欄位，**不驗簽、不拿來做任何授權判斷**。
//! - 永遠不回傳任何 token 內容。

use base64::Engine;
use serde::Serialize;
use serde_json::Value;

/// 登入方式。字串與前端 `AgentAccount.method` 一致。
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AuthMethod {
    /// Claude 訂閱（claude.ai 登入）/ ChatGPT 登入。
    Subscription,
    /// CLI 以 API key 登入（Anthropic Console / `codex login --with-api-key`）。
    ApiKey,
    /// 金鑰來自環境變數（優先於 CLI 的登入）。
    Env,
}

/// 回給前端的帳號狀態。
#[derive(Clone, Debug, Default, Serialize, PartialEq)]
pub struct AgentAccount {
    pub provider: String,
    pub installed: bool,
    pub logged_in: bool,
    pub method: Option<AuthMethod>,
    pub email: Option<String>,
    pub plan: Option<String>,
    pub org: Option<String>,
    /// CLI 本身處於登入狀態才能登出；只靠環境變數時登出沒有意義。
    pub can_logout: bool,
    /// 給人看的補充說明（已翻譯）。
    pub note: Option<String>,
}

/// `claude auth status --json` 解析結果。
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ClaudeStatus {
    pub logged_in: bool,
    pub method: Option<AuthMethod>,
    pub email: Option<String>,
    pub org: Option<String>,
    pub subscription: Option<String>,
    pub config_dir: Option<String>,
}

fn str_at<'a>(v: &'a Value, keys: &[&str]) -> Option<&'a str> {
    keys.iter()
        .find_map(|k| v.get(*k).and_then(Value::as_str))
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

fn owned(v: &Value, keys: &[&str]) -> Option<String> {
    str_at(v, keys).map(String::from)
}

/// 解析 `claude auth status --json`。不是 JSON（舊版 CLI 沒有 `auth` 子指令）回 `None`，
/// 呼叫端據此退回舊的偵測方式、登入也改用舊指令。
pub fn parse_claude_status(out: &str) -> Option<ClaudeStatus> {
    // 有些版本會在 JSON 前面印警告行：從第一個 `{` 開始解。
    let start = out.find('{')?;
    let end = out.rfind('}')?;
    let v: Value = serde_json::from_str(out.get(start..=end)?).ok()?;
    let logged_in = v.get("loggedIn").and_then(Value::as_bool)?;
    let method = match str_at(&v, &["authMethod"]).map(str::to_ascii_lowercase) {
        _ if !logged_in => None,
        None => Some(AuthMethod::Subscription),
        Some(m) if m == "none" => None,
        Some(m) if m.contains("api") || m.contains("console") || m.contains("key") => Some(AuthMethod::ApiKey),
        Some(_) => Some(AuthMethod::Subscription),
    };
    Some(ClaudeStatus {
        logged_in,
        method,
        email: owned(&v, &["email", "emailAddress"]),
        org: owned(&v, &["orgName", "organizationName"]),
        subscription: owned(&v, &["subscriptionType", "subscription"]),
        config_dir: owned(&v, &["configDirectory"]),
    })
}

/// `~/.claude.json` 的 `oauthAccount`：(email, 組織名稱, 方案類型)。方案類型如 `claude_max`。
pub fn claude_oauth_account(claude_json: &str) -> (Option<String>, Option<String>, Option<String>) {
    let Ok(v) = serde_json::from_str::<Value>(claude_json) else {
        return (None, None, None);
    };
    let Some(acc) = v.get("oauthAccount") else {
        return (None, None, None);
    };
    (
        owned(acc, &["emailAddress", "email"]),
        owned(acc, &["organizationName"]),
        owned(acc, &["organizationType"]),
    )
}

/// `.credentials.json` 的 `claudeAiOauth.subscriptionType`（如 `max` / `pro`）。
pub fn claude_credentials_plan(credentials_json: &str) -> Option<String> {
    let v: Value = serde_json::from_str(credentials_json).ok()?;
    owned(v.get("claudeAiOauth")?, &["subscriptionType"])
}

fn title_case(s: &str) -> String {
    s.split(['_', '-', ' '])
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut c = w.chars();
            match c.next() {
                Some(f) => f.to_uppercase().collect::<String>() + &c.as_str().to_ascii_lowercase(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// 方案代碼 → 顯示名。`max` / `claude_max` / `default_claude_max_20x` 一律收斂成 `Claude Max`。
pub fn claude_plan_label(raw: &str) -> Option<String> {
    let s = raw.trim().to_ascii_lowercase();
    if s.is_empty() || s == "none" || s == "null" {
        return None;
    }
    for (needle, label) in [("enterprise", "Enterprise"), ("team", "Team"), ("max", "Max"), ("pro", "Pro"), ("free", "Free")] {
        if s.contains(needle) {
            return Some(format!("Claude {label}"));
        }
    }
    Some(format!("Claude {}", title_case(s.trim_start_matches("claude_"))))
}

/// `codex login status` → (已登入, 方式)。Codex 未登入時 exit code 非 0，訊息可能在 stderr，
/// 所以呼叫端把 stdout + stderr 一起丟進來。
pub fn parse_codex_status(text: &str, success: bool) -> (bool, Option<AuthMethod>) {
    let lower = text.to_ascii_lowercase();
    if !success || lower.contains("not logged in") || !lower.contains("logged in") {
        return (false, None);
    }
    let method = if lower.contains("api key") { AuthMethod::ApiKey } else { AuthMethod::Subscription };
    (true, Some(method))
}

/// JWT 的 payload（不驗簽，只拿顯示用欄位）。
pub fn jwt_payload(token: &str) -> Option<Value> {
    let part = token.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(part.trim_end_matches('='))
        .ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Codex `auth.json` → (方式, email, 方案顯示名)。
pub fn codex_auth_info(auth_json: &str) -> (Option<AuthMethod>, Option<String>, Option<String>) {
    let Ok(v) = serde_json::from_str::<Value>(auth_json) else {
        return (None, None, None);
    };
    let mode = str_at(&v, &["auth_mode"]).map(str::to_ascii_lowercase);
    let has_key = v.get("OPENAI_API_KEY").and_then(Value::as_str).is_some_and(|s| !s.trim().is_empty());
    let method = match mode.as_deref() {
        Some(m) if m.contains("chatgpt") => Some(AuthMethod::Subscription),
        Some(m) if m.contains("api") => Some(AuthMethod::ApiKey),
        _ if has_key => Some(AuthMethod::ApiKey),
        _ => None,
    };
    let claims = v
        .get("tokens")
        .and_then(|t| t.get("id_token"))
        .and_then(Value::as_str)
        .and_then(jwt_payload);
    let email = claims.as_ref().and_then(|c| owned(c, &["email"]));
    let plan = claims
        .as_ref()
        .and_then(|c| c.get("https://api.openai.com/auth"))
        .and_then(|a| str_at(a, &["chatgpt_plan_type"]))
        .and_then(codex_plan_label);
    let method = method.or(if claims.is_some() { Some(AuthMethod::Subscription) } else { None });
    (method, email, plan)
}

/// ChatGPT 方案代碼 → 顯示名（`plus` → `ChatGPT Plus`）。
pub fn codex_plan_label(raw: &str) -> Option<String> {
    let s = raw.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("none") {
        return None;
    }
    Some(format!("ChatGPT {}", title_case(s)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn claude_status_logged_out() {
        let out = r#"{"loggedIn": false, "authMethod": "none", "apiProvider": "firstParty", "configDirectory": "C:\\Users\\me\\.claude"}"#;
        let s = parse_claude_status(out).unwrap();
        assert!(!s.logged_in);
        assert_eq!(s.method, None);
        assert_eq!(s.config_dir.as_deref(), Some(r"C:\Users\me\.claude"));
    }

    #[test]
    fn claude_status_logged_in_with_extra_fields_and_leading_noise() {
        let out = "warning: something\n{\"loggedIn\":true,\"authMethod\":\"claude.ai\",\"email\":\"a@b.c\",\"orgName\":\"Acme\",\"subscriptionType\":\"max\"}\n";
        let s = parse_claude_status(out).unwrap();
        assert!(s.logged_in);
        assert_eq!(s.method, Some(AuthMethod::Subscription));
        assert_eq!(s.email.as_deref(), Some("a@b.c"));
        assert_eq!(s.org.as_deref(), Some("Acme"));
        assert_eq!(s.subscription.as_deref(), Some("max"));

        let api = parse_claude_status(r#"{"loggedIn":true,"authMethod":"console_api_key"}"#).unwrap();
        assert_eq!(api.method, Some(AuthMethod::ApiKey));
    }

    #[test]
    fn claude_status_old_cli_is_none() {
        assert!(parse_claude_status("error: unknown command 'auth'").is_none());
        assert!(parse_claude_status("{\"foo\":1}").is_none());
    }

    #[test]
    fn claude_local_files() {
        let cj = r#"{"numStartups":3,"oauthAccount":{"emailAddress":"me@x.io","organizationName":"Me's Org","organizationType":"claude_max"}}"#;
        assert_eq!(
            claude_oauth_account(cj),
            (Some("me@x.io".into()), Some("Me's Org".into()), Some("claude_max".into()))
        );
        assert_eq!(claude_oauth_account("{}"), (None, None, None));
        assert_eq!(claude_oauth_account("not json"), (None, None, None));
        let cred = r#"{"claudeAiOauth":{"accessToken":"secret","subscriptionType":"pro"}}"#;
        assert_eq!(claude_credentials_plan(cred).as_deref(), Some("pro"));
    }

    #[test]
    fn claude_plan_labels() {
        assert_eq!(claude_plan_label("max").as_deref(), Some("Claude Max"));
        assert_eq!(claude_plan_label("claude_max").as_deref(), Some("Claude Max"));
        assert_eq!(claude_plan_label("default_claude_max_20x").as_deref(), Some("Claude Max"));
        assert_eq!(claude_plan_label("pro").as_deref(), Some("Claude Pro"));
        assert_eq!(claude_plan_label("claude_team").as_deref(), Some("Claude Team"));
        assert_eq!(claude_plan_label("claude_edu").as_deref(), Some("Claude Edu"));
        assert_eq!(claude_plan_label(""), None);
        assert_eq!(claude_plan_label("none"), None);
    }

    #[test]
    fn codex_status_text() {
        assert_eq!(parse_codex_status("Logged in using ChatGPT\n", true), (true, Some(AuthMethod::Subscription)));
        assert_eq!(parse_codex_status("Logged in using an API key - sk-***abc", true), (true, Some(AuthMethod::ApiKey)));
        assert_eq!(parse_codex_status("Not logged in", false), (false, None));
        assert_eq!(parse_codex_status("Not logged in", true), (false, None));
        assert_eq!(parse_codex_status("Logged in using ChatGPT", false), (false, None));
    }

    fn fake_jwt(payload: &str) -> String {
        let b = base64::engine::general_purpose::URL_SAFE_NO_PAD;
        format!("{}.{}.sig", b.encode(r#"{"alg":"none"}"#), b.encode(payload))
    }

    #[test]
    fn codex_auth_json_reads_email_and_plan_without_exposing_tokens() {
        let id = fake_jwt(r#"{"email":"u@openai.test","https://api.openai.com/auth":{"chatgpt_plan_type":"plus"}}"#);
        let auth = format!(r#"{{"auth_mode":"chatgpt","OPENAI_API_KEY":null,"tokens":{{"id_token":"{id}","access_token":"x"}}}}"#);
        let (m, email, plan) = codex_auth_info(&auth);
        assert_eq!(m, Some(AuthMethod::Subscription));
        assert_eq!(email.as_deref(), Some("u@openai.test"));
        assert_eq!(plan.as_deref(), Some("ChatGPT Plus"));

        let key_only = r#"{"OPENAI_API_KEY":"sk-test"}"#;
        assert_eq!(codex_auth_info(key_only), (Some(AuthMethod::ApiKey), None, None));
        assert_eq!(codex_auth_info("garbage"), (None, None, None));
    }

    #[test]
    fn jwt_payload_tolerates_padding_and_rejects_garbage() {
        let b = base64::engine::general_purpose::URL_SAFE;
        let tok = format!("h.{}.s", b.encode(r#"{"a":1}"#));
        assert_eq!(jwt_payload(&tok).unwrap()["a"], 1);
        assert!(jwt_payload("nodots").is_none());
        assert!(jwt_payload("a.!!!.c").is_none());
    }

    #[test]
    fn plan_label_title_cases() {
        assert_eq!(codex_plan_label("pro").as_deref(), Some("ChatGPT Pro"));
        assert_eq!(codex_plan_label("team").as_deref(), Some("ChatGPT Team"));
        assert_eq!(codex_plan_label(""), None);
    }

    #[test]
    fn account_serializes_method_snake_case() {
        let a = AgentAccount { method: Some(AuthMethod::ApiKey), ..Default::default() };
        let v = serde_json::to_value(&a).unwrap();
        assert_eq!(v["method"], "api_key");
        assert!(v["email"].is_null());
    }
}
