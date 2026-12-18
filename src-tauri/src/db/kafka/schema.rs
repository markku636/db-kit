//! Confluent Schema Registry 用戶端：列 subjects / 取 schema，並依 wire-format schema id 解 Avro binary。
//!
//! Wire 格式：magic byte `0x00` + schema id（int32 big-endian）+ payload。
//! Avro → JSON 完整解碼；Protobuf / JSON-schema MVP 為顯示-only（protobuf 需 descriptor）。
//!
//! 註：SR 密碼存於 OS keychain，連線前由 store / commands hydrate 回 options。

use std::collections::HashMap;
use std::sync::Arc;

use parking_lot::Mutex;
use reqwest::Client;
use serde::Deserialize;

use super::dto::{KafkaSchema, KafkaSchemaSubject};
use super::{query_err, KafkaDriver};
use crate::error::{AppError, AppResult};

impl KafkaDriver {
    fn require_sr(&self) -> AppResult<&SchemaRegistry> {
        self.schema
            .as_deref()
            .ok_or_else(|| AppError::Unsupported(t!("此連線未設定 Schema Registry").into()))
    }

    /// 列出 Schema Registry 的 subjects。
    pub async fn schema_subjects(&self) -> AppResult<Vec<KafkaSchemaSubject>> {
        self.require_sr()?.list_subjects().await
    }

    /// 取某 subject 指定版本（<=0 為 latest）的 schema。
    pub async fn get_schema(&self, subject: &str, version: i32) -> AppResult<KafkaSchema> {
        self.require_sr()?.get_schema(subject, version).await
    }

    pub async fn schema_register(&self, subject: &str, schema: &str, schema_type: &str) -> AppResult<i32> {
        self.require_sr()?.register_schema(subject, schema, schema_type).await
    }
    pub async fn schema_compat_check(&self, subject: &str, schema: &str, schema_type: &str) -> AppResult<(bool, Vec<String>)> {
        self.require_sr()?.check_compatibility(subject, schema, schema_type).await
    }
    pub async fn schema_compat_get(&self, subject: Option<&str>) -> AppResult<(String, bool)> {
        self.require_sr()?.get_compatibility(subject).await
    }
    pub async fn schema_compat_set(&self, subject: Option<&str>, level: &str) -> AppResult<()> {
        self.require_sr()?.set_compatibility(subject, level).await
    }
    pub async fn schema_delete_subject(&self, subject: &str) -> AppResult<Vec<i32>> {
        self.require_sr()?.delete_subject(subject).await
    }
    pub async fn schema_delete_version(&self, subject: &str, version: i32) -> AppResult<i32> {
        self.require_sr()?.delete_version(subject, version).await
    }
}

/// 解析 /config 回應的 compatibilityLevel。
async fn parse_compat_level(resp: reqwest::Response) -> AppResult<String> {
    #[derive(Deserialize)]
    struct Resp {
        #[serde(rename = "compatibilityLevel")]
        compatibility_level: String,
    }
    let r: Resp = resp.json().await.map_err(query_err)?;
    Ok(r.compatibility_level)
}

/// 檢查 SR 回應狀態；非 2xx 時把 body（含 SR error_code / message）納入錯誤。
async fn check_sr_status(resp: reqwest::Response) -> AppResult<reqwest::Response> {
    if resp.status().is_success() {
        return Ok(resp);
    }
    let code = resp.status().as_u16();
    let body = resp.text().await.unwrap_or_default();
    Err(AppError::Query(format!("Schema Registry {code}：{body}")))
}

#[derive(Clone)]
struct CachedSchema {
    schema_type: String,
    parsed: ParsedSchema,
}

/// 已解析的 schema（依 id 快取；id 不可變 → 無需失效）。
#[derive(Clone)]
enum ParsedSchema {
    Avro(Arc<apache_avro::Schema>),
    /// (DescriptorPool, root 檔名)。
    Proto(Arc<prost_reflect::DescriptorPool>, String),
    None,
}

/// SR schema 參照（protobuf import 依賴）。
#[derive(Deserialize, Clone)]
struct SrReference {
    name: String,
    subject: String,
    version: i32,
}

pub struct SchemaRegistry {
    base_url: String,
    user: Option<String>,
    pass: Option<String>,
    client: Client,
    /// schema id → 已取回並（Avro 時）解析的 schema。
    cache: Mutex<HashMap<i32, CachedSchema>>,
    /// subject → 最新 (id, Avro schema)，供發佈端 Avro 編碼；編碼失敗即失效重抓。
    subject_cache: Mutex<HashMap<String, (i32, Arc<apache_avro::Schema>)>>,
}

#[derive(Deserialize)]
struct SubjectVersionResp {
    id: i32,
    version: i32,
    schema: String,
    #[serde(rename = "schemaType")]
    schema_type: Option<String>,
}

#[derive(Deserialize)]
struct SchemaByIdResp {
    schema: String,
    #[serde(rename = "schemaType")]
    schema_type: Option<String>,
    #[serde(default)]
    references: Vec<SrReference>,
}

/// SR 的「subject 不存在」404 特徵（錯誤碼 40401 或訊息）。
fn is_subject_not_found(body: &str) -> bool {
    body.contains("40401") || body.to_ascii_lowercase().contains("subject not found")
}

impl SchemaRegistry {
    pub fn new(base_url: &str, user: Option<String>, pass: Option<String>) -> AppResult<Self> {
        // 避免 SR 的主機被防火牆黑洞時，整條 IPC 指令無限期掛住（比照 Management client）。
        let client = Client::builder()
            .connect_timeout(std::time::Duration::from_secs(10))
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(query_err)?;
        Ok(Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            user,
            pass,
            client,
            cache: Mutex::new(HashMap::new()),
            subject_cache: Mutex::new(HashMap::new()),
        })
    }

    /// 取 subject latest 的 (id, Avro schema)，供發佈端編碼（快取；`refresh` 強制重抓）。
    async fn latest_avro_schema(
        &self,
        subject: &str,
        refresh: bool,
    ) -> AppResult<(i32, Arc<apache_avro::Schema>)> {
        if !refresh {
            if let Some(c) = self.subject_cache.lock().get(subject).cloned() {
                return Ok(c);
            }
        }
        let resp: SubjectVersionResp = self
            .get(format!("{}/subjects/{}/versions/latest", self.base_url, subject))
            .send()
            .await
            .map_err(query_err)?
            .error_for_status()
            .map_err(query_err)?
            .json()
            .await
            .map_err(query_err)?;
        let stype = resp.schema_type.unwrap_or_else(|| "AVRO".to_string());
        if !stype.eq_ignore_ascii_case("AVRO") {
            return Err(AppError::Unsupported(
                t!("僅支援以 Avro 序列化發佈（此 subject 非 AVRO）").into(),
            ));
        }
        let schema = apache_avro::Schema::parse_str(&resp.schema)
            .map_err(|e| AppError::Query(tf!("解析 Avro schema 失敗：{e}", e = e)))?;
        let entry = (resp.id, Arc::new(schema));
        self.subject_cache
            .lock()
            .insert(subject.to_string(), entry.clone());
        Ok(entry)
    }

    /// 以 subject latest 的 Avro schema 把 JSON 文字編為 Confluent wire-format bytes。
    /// 先以快取 schema 編碼；失敗（可能 schema 已演進）即重抓 latest 再試一次。
    pub async fn encode_json(&self, subject: &str, json_text: &str) -> AppResult<Vec<u8>> {
        let jv: serde_json::Value = serde_json::from_str(json_text)
            .map_err(|e| AppError::Query(tf!("value 非合法 JSON：{e}", e = e)))?;
        for attempt in 0..2 {
            let (id, schema) = self.latest_avro_schema(subject, attempt == 1).await?;
            let av = apache_avro::types::Value::from(jv.clone());
            let resolved = match av.resolve(&schema) {
                Ok(v) => v,
                Err(e) => {
                    if attempt == 0 {
                        continue; // 可能 schema 演進 → 重抓再試
                    }
                    return Err(AppError::Query(tf!("JSON 無法套入 Avro schema：{e}", e = e)));
                }
            };
            match apache_avro::to_avro_datum(&schema, resolved) {
                Ok(datum) => {
                    let mut out = Vec::with_capacity(5 + datum.len());
                    out.push(0x00);
                    out.extend_from_slice(&id.to_be_bytes());
                    out.extend_from_slice(&datum);
                    return Ok(out);
                }
                Err(e) => {
                    if attempt == 0 {
                        continue;
                    }
                    return Err(AppError::Query(tf!("Avro 編碼失敗：{e}", e = e)));
                }
            }
        }
        Err(AppError::Query(t!("Avro 編碼失敗").into()))
    }

    fn get(&self, url: String) -> reqwest::RequestBuilder {
        self.req(reqwest::Method::GET, url)
    }

    /// 通用請求建構（帶 basic auth）。
    fn req(&self, method: reqwest::Method, url: String) -> reqwest::RequestBuilder {
        let mut rb = self.client.request(method, url);
        if let Some(u) = &self.user {
            rb = rb.basic_auth(u, self.pass.clone());
        }
        rb
    }

    /// 註冊新 schema 版本（POST /subjects/{s}/versions）。回傳 schema id。
    pub async fn register_schema(
        &self,
        subject: &str,
        schema: &str,
        schema_type: &str,
    ) -> AppResult<i32> {
        #[derive(serde::Serialize)]
        struct Body<'a> {
            schema: &'a str,
            #[serde(rename = "schemaType")]
            schema_type: &'a str,
        }
        #[derive(Deserialize)]
        struct Resp {
            id: i32,
        }
        let resp = self
            .req(
                reqwest::Method::POST,
                format!("{}/subjects/{}/versions", self.base_url, subject),
            )
            .json(&Body { schema, schema_type })
            .send()
            .await
            .map_err(query_err)?;
        let resp = check_sr_status(resp).await?;
        let r: Resp = resp.json().await.map_err(query_err)?;
        // subject 快取失效（schema 可能已演進）。
        self.subject_cache.lock().remove(subject);
        Ok(r.id)
    }

    /// 檢查 schema 對 subject latest 的相容性（POST /compatibility/.../latest?verbose=true）。
    pub async fn check_compatibility(
        &self,
        subject: &str,
        schema: &str,
        schema_type: &str,
    ) -> AppResult<(bool, Vec<String>)> {
        #[derive(serde::Serialize)]
        struct Body<'a> {
            schema: &'a str,
            #[serde(rename = "schemaType")]
            schema_type: &'a str,
        }
        #[derive(Deserialize)]
        struct Resp {
            is_compatible: bool,
            #[serde(default)]
            messages: Vec<String>,
        }
        let resp = self
            .req(
                reqwest::Method::POST,
                format!(
                    "{}/compatibility/subjects/{}/versions/latest?verbose=true",
                    self.base_url, subject
                ),
            )
            .json(&Body { schema, schema_type })
            .send()
            .await
            .map_err(query_err)?;
        // subject 尚無版本時 SR 回 404（40401 / "Subject not found"）→ 視為相容（首個版本）。
        // 其他 404（base URL 指到別的服務、路徑打錯）不能當成相容，否則會誤准註冊。
        if resp.status().as_u16() == 404 {
            let body = resp.text().await.unwrap_or_default();
            if is_subject_not_found(&body) {
                return Ok((true, vec![]));
            }
            return Err(AppError::Query(tf!("相容性檢查失敗（HTTP 404）：{body}", body = body)));
        }
        let resp = check_sr_status(resp).await?;
        let r: Resp = resp.json().await.map_err(query_err)?;
        Ok((r.is_compatible, r.messages))
    }

    /// 取相容性層級（subject 為 None 取全域）。404（未設定 subject 層）回全域並標 inherited。
    pub async fn get_compatibility(&self, subject: Option<&str>) -> AppResult<(String, bool)> {
        // 先試 subject 層（若有），404 → 回全域並標 inherited。
        if let Some(s) = subject {
            let url = format!("{}/config/{}", self.base_url, s);
            let resp = self.get(url).send().await.map_err(query_err)?;
            if resp.status().as_u16() != 404 {
                let resp = check_sr_status(resp).await?;
                return Ok((parse_compat_level(resp).await?, false));
            }
            let level = self.fetch_global_compat().await?;
            return Ok((level, true));
        }
        Ok((self.fetch_global_compat().await?, false))
    }

    async fn fetch_global_compat(&self) -> AppResult<String> {
        let resp = self
            .get(format!("{}/config", self.base_url))
            .send()
            .await
            .map_err(query_err)?;
        let resp = check_sr_status(resp).await?;
        parse_compat_level(resp).await
    }

    /// 設定相容性層級（PUT /config[/{s}]）。
    pub async fn set_compatibility(&self, subject: Option<&str>, level: &str) -> AppResult<()> {
        #[derive(serde::Serialize)]
        struct Body<'a> {
            compatibility: &'a str,
        }
        let url = match subject {
            Some(s) => format!("{}/config/{}", self.base_url, s),
            None => format!("{}/config", self.base_url),
        };
        let resp = self
            .req(reqwest::Method::PUT, url)
            .json(&Body { compatibility: level })
            .send()
            .await
            .map_err(query_err)?;
        check_sr_status(resp).await?;
        Ok(())
    }

    /// 軟刪除 subject（DELETE /subjects/{s}）。回傳被刪版本清單。
    pub async fn delete_subject(&self, subject: &str) -> AppResult<Vec<i32>> {
        let resp = self
            .req(
                reqwest::Method::DELETE,
                format!("{}/subjects/{}", self.base_url, subject),
            )
            .send()
            .await
            .map_err(query_err)?;
        let resp = check_sr_status(resp).await?;
        self.subject_cache.lock().remove(subject);
        Ok(resp.json().await.unwrap_or_default())
    }

    /// 軟刪除某版本（DELETE /subjects/{s}/versions/{v}）。回傳被刪版本號。
    pub async fn delete_version(&self, subject: &str, version: i32) -> AppResult<i32> {
        let resp = self
            .req(
                reqwest::Method::DELETE,
                format!("{}/subjects/{}/versions/{}", self.base_url, subject, version),
            )
            .send()
            .await
            .map_err(query_err)?;
        let resp = check_sr_status(resp).await?;
        self.subject_cache.lock().remove(subject);
        Ok(resp.json().await.unwrap_or(version))
    }

    /// 列出所有 subject 與其版本。
    pub async fn list_subjects(&self) -> AppResult<Vec<KafkaSchemaSubject>> {
        let subjects: Vec<String> = self
            .get(format!("{}/subjects", self.base_url))
            .send()
            .await
            .map_err(query_err)?
            .error_for_status()
            .map_err(query_err)?
            .json()
            .await
            .map_err(query_err)?;

        let mut out = Vec::with_capacity(subjects.len());
        for s in subjects {
            let versions: Vec<i32> = self
                .get(format!("{}/subjects/{}/versions", self.base_url, s))
                .send()
                .await
                .map_err(query_err)?
                .json()
                .await
                .unwrap_or_default();
            let latest = versions.iter().copied().max().unwrap_or(0);
            out.push(KafkaSchemaSubject {
                subject: s,
                versions,
                latest,
            });
        }
        out.sort_by(|a, b| a.subject.cmp(&b.subject));
        Ok(out)
    }

    /// 取某 subject 指定版本（version <= 0 視為 latest）的 schema。
    pub async fn get_schema(&self, subject: &str, version: i32) -> AppResult<KafkaSchema> {
        let ver = if version <= 0 {
            "latest".to_string()
        } else {
            version.to_string()
        };
        let resp: SubjectVersionResp = self
            .get(format!(
                "{}/subjects/{}/versions/{}",
                self.base_url, subject, ver
            ))
            .send()
            .await
            .map_err(query_err)?
            .error_for_status()
            .map_err(query_err)?
            .json()
            .await
            .map_err(query_err)?;
        Ok(KafkaSchema {
            subject: subject.to_string(),
            version: resp.version,
            id: resp.id,
            schema_type: resp.schema_type.unwrap_or_else(|| "AVRO".to_string()),
            schema: resp.schema,
        })
    }

    /// 依 id 取回並快取 schema（Avro 時解析成 apache_avro::Schema）。
    async fn schema_by_id(&self, id: i32) -> AppResult<CachedSchema> {
        if let Some(c) = self.cache.lock().get(&id).cloned() {
            return Ok(c);
        }
        let resp: SchemaByIdResp = self
            .get(format!("{}/schemas/ids/{}", self.base_url, id))
            .send()
            .await
            .map_err(query_err)?
            .error_for_status()
            .map_err(query_err)?
            .json()
            .await
            .map_err(query_err)?;
        let schema_type = resp.schema_type.unwrap_or_else(|| "AVRO".to_string());
        let parsed = if schema_type.eq_ignore_ascii_case("AVRO") {
            apache_avro::Schema::parse_str(&resp.schema)
                .ok()
                .map(|s| ParsedSchema::Avro(Arc::new(s)))
                .unwrap_or(ParsedSchema::None)
        } else if schema_type.eq_ignore_ascii_case("PROTOBUF") {
            // 遞迴取回 references（.proto import 依賴），編出 DescriptorPool。root 檔名固定。
            const ROOT: &str = "__dbkit_root.proto";
            let mut files: Vec<(String, String)> = vec![(ROOT.to_string(), resp.schema.clone())];
            let mut depth = 0;
            let mut queue: Vec<SrReference> = resp.references.clone();
            while let Some(r) = queue.pop() {
                depth += 1;
                if depth > 50 {
                    break; // 遞迴保險
                }
                if files.iter().any(|(n, _)| n == &r.name) {
                    continue;
                }
                if let Ok((text, refs)) = self.fetch_ref_schema(&r.subject, r.version).await {
                    files.push((r.name.clone(), text));
                    queue.extend(refs);
                }
            }
            super::proto::compile_pool(&files, ROOT)
                .ok()
                .map(|pool| ParsedSchema::Proto(Arc::new(pool), ROOT.to_string()))
                .unwrap_or(ParsedSchema::None)
        } else {
            ParsedSchema::None
        };
        let cached = CachedSchema {
            schema_type,
            parsed,
        };
        self.cache.lock().insert(id, cached.clone());
        Ok(cached)
    }

    /// 取某 subject 版本的 .proto 文字 + 其 references（供 protobuf 依賴遞迴）。
    async fn fetch_ref_schema(&self, subject: &str, version: i32) -> AppResult<(String, Vec<SrReference>)> {
        #[derive(Deserialize)]
        struct Resp {
            schema: String,
            #[serde(default)]
            references: Vec<SrReference>,
        }
        let ver = if version <= 0 { "latest".to_string() } else { version.to_string() };
        let r: Resp = self
            .get(format!("{}/subjects/{}/versions/{}", self.base_url, subject, ver))
            .send()
            .await
            .map_err(query_err)?
            .error_for_status()
            .map_err(query_err)?
            .json()
            .await
            .map_err(query_err)?;
        Ok((r.schema, r.references))
    }

    /// 解 Confluent wire-format value → (顯示字串, encoding, schema_id)。非框架格式回 None。
    pub async fn decode(&self, bytes: &[u8]) -> Option<(String, String, i32)> {
        if bytes.len() < 5 || bytes[0] != 0x00 {
            return None;
        }
        let id = i32::from_be_bytes([bytes[1], bytes[2], bytes[3], bytes[4]]);
        let cached = self.schema_by_id(id).await.ok()?;
        match &cached.parsed {
            ParsedSchema::Avro(schema) => {
                let mut cursor = &bytes[5..];
                if let Ok(value) = apache_avro::from_avro_datum(schema, &mut cursor, None) {
                    // apache_avro::types::Value 未實作 Serialize，經 TryFrom → serde_json::Value。
                    if let Ok(jv) = serde_json::Value::try_from(value) {
                        if let Ok(json) = serde_json::to_string_pretty(&jv) {
                            return Some((json, "avro".to_string(), id));
                        }
                    }
                }
                Some((tf!("(avro schema id {id}，解碼失敗)", id = id), "avro".to_string(), id))
            }
            ParsedSchema::Proto(pool, root) => {
                // wire：0x00 + id(4) + message-indexes(zigzag varint) + protobuf payload。
                let rest = &bytes[5..];
                let decoded = super::proto::read_message_indexes(rest).and_then(|(idx, consumed)| {
                    let desc = super::proto::resolve_message(pool, root, &idx)?;
                    super::proto::decode_dynamic(desc, &rest[consumed..]).ok()
                });
                match decoded {
                    Some(json) => Some((json, "protobuf".to_string(), id)),
                    None => Some((tf!("(protobuf schema id {id}，未解碼)", id = id), "protobuf".to_string(), id)),
                }
            }
            ParsedSchema::None => {
                let enc = cached.schema_type.to_lowercase();
                Some((tf!("({enc} schema id {id}，未解碼)", enc = enc, id = id), enc, id))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::is_subject_not_found;

    #[test]
    fn only_subject_not_found_404_is_treated_as_compatible() {
        assert!(is_subject_not_found(r#"{"error_code":40401,"message":"Subject not found"}"#));
        assert!(!is_subject_not_found(r#"{"error_code":404,"message":"Not Found"}"#));
        assert!(!is_subject_not_found("<html>404 page not found</html>"));
    }
}