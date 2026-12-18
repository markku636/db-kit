//! 本機終端機的 Tauri command（薄包裝）：與 SSH 終端機同一套 Channel / 事件形狀，
//! 差別只在沒有連線 id、也不需要認證。輸出走 `local-term-open` 的 Channel（raw bytes），
//! 結束發 `local-term-exit`（前端依 term_id 過濾）。

use std::sync::Arc;

use serde::Serialize;
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, State};

use super::AppState;
use crate::error::AppResult;
use crate::local_terminal::{LocalShellList, LocalTerm};
use crate::ssh::terminal::{decode_b64_input, TermEvent, TermSink};

#[derive(Clone, Serialize)]
pub struct LocalTermExit {
    pub term_id: String,
    pub status: Option<u32>,
    pub signal: Option<String>,
}

/// 偵測本機可用的 shell（PATH / 常見安裝目錄 / 環境變數），供側欄「本機連線」列出。
#[tauri::command]
pub async fn local_term_shells() -> AppResult<LocalShellList> {
    Ok(crate::local_terminal::shell_list())
}

/// 開一個本機 shell（`shell` = `local_term_shells` 的 id；null/省略 = 預設）。
/// 輸出走 `on_output`（`InvokeResponseBody::Raw` → 前端 ArrayBuffer）。
#[tauri::command]
pub async fn local_term_open(
    app: AppHandle,
    state: State<'_, AppState>,
    cols: u32,
    rows: u32,
    shell: Option<String>,
    on_output: Channel<InvokeResponseBody>,
) -> AppResult<String> {
    let term_id = uuid::Uuid::new_v4().to_string();
    let sink: TermSink = {
        let app = app.clone();
        let tid = term_id.clone();
        Arc::new(move |ev| match ev {
            TermEvent::Data(bytes) => {
                let _ = on_output.send(InvokeResponseBody::Raw(bytes));
            }
            TermEvent::Exit { status, signal } => {
                let _ = app.emit(
                    "local-term-exit",
                    LocalTermExit { term_id: tid.clone(), status, signal },
                );
            }
        })
    };
    let term = LocalTerm::open(cols, rows, shell, sink)?;
    state.local.insert(term_id.clone(), term)?;
    Ok(term_id)
}

/// xterm `onData` / `onBinary` 的輸入（base64）。
#[tauri::command]
pub async fn local_term_write(
    state: State<'_, AppState>,
    term_id: String,
    data_b64: String,
) -> AppResult<()> {
    let term = state.local.term(&term_id)?;
    term.write(&decode_b64_input(&data_b64)?)
}

/// 送一整行（後端補 `\r`）。命令列輸入條與 AI 送到終端機專用。
#[tauri::command]
pub async fn local_term_send_line(
    state: State<'_, AppState>,
    term_id: String,
    line: String,
) -> AppResult<()> {
    let term = state.local.term(&term_id)?;
    term.send_line(&line)
}

#[tauri::command]
pub async fn local_term_resize(
    state: State<'_, AppState>,
    term_id: String,
    cols: u32,
    rows: u32,
) -> AppResult<()> {
    let term = state.local.term(&term_id)?;
    term.resize(cols, rows)
}

#[tauri::command]
pub async fn local_term_close(state: State<'_, AppState>, term_id: String) -> AppResult<()> {
    if let Some(term) = state.local.remove(&term_id) {
        term.close();
    }
    Ok(())
}
