export type Lang = "ja" | "en";

const dict = {
  // Header / Nav
  "workflows": { ja: "ワークフロー一覧", en: "Workflows" },
  "workflow_count": { ja: "件", en: "" },

  // Command prompts
  "cmd_list": { ja: "$ 一覧を表示", en: "$ list" },
  "cmd_run": { ja: "$ 実行する", en: "$ run" },
  "cmd_running": { ja: "実行中...", en: "running..." },

  // Table headers
  "col_name": { ja: "名前", en: "NAME" },
  "col_nodes": { ja: "ステップ数", en: "STEPS" },
  "col_status": { ja: "状態", en: "STATUS" },
  "col_last_run": { ja: "最後の実行", en: "LAST RUN" },

  // Status
  "status_ok": { ja: "成功", en: "OK" },
  "status_err": { ja: "失敗", en: "ERR" },
  "status_run": { ja: "実行中", en: "RUN" },
  "status_none": { ja: "--", en: "--" },
  "status_running_node": { ja: "実行中", en: "running" },
  "status_failed": { ja: "失敗", en: "failed" },
  "date_none": { ja: "まだなし", en: "never" },

  // Sections
  "section_steps": { ja: "ステップ", en: "STEPS" },
  "section_history": { ja: "実行きろく", en: "HISTORY" },

  // Actions
  "show": { ja: "見る", en: "show" },
  "hide": { ja: "とじる", en: "hide" },

  // Loading / Empty
  "loading": { ja: "読みこみ中", en: "loading" },
  "no_workflows": { ja: "ワークフローがありません", en: "no workflows found." },
  "no_history": { ja: "まだ実行していません", en: "no runs yet" },

  // Node editor
  "node_label": { ja: "名前", en: "label" },
  "node_prompt": { ja: "プロンプト", en: "prompt" },
  "node_save": { ja: "保存", en: "save" },
  "node_saved": { ja: "保存しました", en: "saved" },
  "node_delete": { ja: "このステップを削除", en: "delete this step" },
  "node_add": { ja: "+ ステップ追加", en: "+ add step" },
  "cli_placeholder": { ja: "ここにコマンドを入力できます", en: "type a command below" },

  // Lang toggle
  "lang_label": { ja: "EN", en: "JA" },

  // Hero / Chat
  "terminal": { ja: "ターミナル", en: "Terminal" },
  "hero_title": { ja: "AIがアプリを作り、タスクを自動化する", en: "AI builds apps and automates tasks" },
  "hero_subtitle": { ja: "非エンジニアでもアプリが作れる", en: "Build apps without coding experience" },
  "chat_placeholder": { ja: "例: Xで毎日バズる投稿を自動生成したい", en: "e.g. Auto-generate viral X posts daily" },
  "chat_send": { ja: "送信", en: "Send" },
  "chat_generating": { ja: "考え中...", en: "Thinking..." },
  "chat_error": { ja: "エラーが発生しました", en: "An error occurred" },

  // Create modal
  "create_new": { ja: "+ 新規作成", en: "+ New" },
  "create_from_chat": { ja: "AIチャットで作成", en: "Create with AI Chat" },
  "create_from_template": { ja: "テンプレートから作成", en: "Create from Template" },
  "create_empty": { ja: "空のワークフロー", en: "Empty Workflow" },
  "create_modal_title": { ja: "ワークフローを作成", en: "Create Workflow" },

  // Templates
  "templates": { ja: "テンプレート", en: "Templates" },
  "template_use": { ja: "使う", en: "Use" },

  // Dashboard
  "dashboard": { ja: "ダッシュボード", en: "Dashboard" },
  "total_runs": { ja: "総実行数", en: "Total Runs" },
  "success_rate": { ja: "成功率", en: "Success Rate" },
  "avg_duration": { ja: "平均実行時間", en: "Avg Duration" },

  // Delete
  "delete_confirm": { ja: "このワークフローを削除しますか？", en: "Delete this workflow?" },
  "delete_yes": { ja: "削除する", en: "Delete" },
  "delete_cancel": { ja: "キャンセル", en: "Cancel" },
  "delete_wf": { ja: "削除", en: "Delete" },

  // Metrics
  "metrics_github_stars": { ja: "GitHub Stars", en: "GitHub Stars" },
  "metrics_x_likes": { ja: "X いいね合計", en: "X Total Likes" },
  "metrics_x_replies": { ja: "X 返信合計", en: "X Total Replies" },
  "metrics_x_impressions": { ja: "X インプレッション", en: "X Impressions" },
  "metrics_revenue": { ja: "収益", en: "Revenue" },
  "metrics_installs": { ja: "インストール数", en: "Installs" },
  "metrics_last_updated": { ja: "最終更新", en: "Last Updated" },
  "metrics_refresh": { ja: "更新", en: "Refresh" },
  "metrics_refreshing": { ja: "更新中...", en: "Refreshing..." },
  "metrics_business": { ja: "ビジネスメトリクス", en: "Business Metrics" },
  "metrics_github_repos": { ja: "GitHub リポジトリ", en: "GitHub Repos" },
  "metrics_x_recent": { ja: "最新 X 投稿", en: "Recent X Posts" },
  "metrics_no_data": { ja: "データなし", en: "No data" },

  // Misc
  "back": { ja: "← 戻る", en: "← Back" },
  "settings": { ja: "設定", en: "Settings" },

  // Filter tabs
  "filter_all": { ja: "すべて", en: "All" },
  "filter_project": { ja: "アプリ開発", en: "Apps" },
  "filter_workflow": { ja: "自動化", en: "Automation" },

  // Create modal (dual mode)
  "create_app": { ja: "アプリを開発する", en: "Build an App" },
  "create_automation": { ja: "タスクを自動化する", en: "Automate a Task" },
  "create_app_desc": { ja: "テンプレートを選んでアプリ開発を始める", en: "Choose a template and start building an app" },
  "create_automation_desc": { ja: "ワークフローを作成してタスクを自動化する", en: "Create a workflow to automate tasks" },

  // Project
  "project_dir": { ja: "プロジェクトフォルダ", en: "Project Folder" },
  "open_claude_code": { ja: "Claude Code を開く", en: "Open Claude Code" },
  "next_phase": { ja: "次のフェーズへ →", en: "Next Phase →" },
  "copy_prompt": { ja: "コピー", en: "Copy" },
  "copied": { ja: "コピーしました", en: "Copied!" },
  "project_name": { ja: "プロジェクト名", en: "Project Name" },
  "project_desc": { ja: "説明", en: "Description" },
  "project_create": { ja: "作成してClaude Codeを開く", en: "Create & Open Claude Code" },
  "select_template": { ja: "テンプレートを選択", en: "Select a Template" },
  "no_projects": { ja: "プロジェクトがありません", en: "no projects found." },
  "type_project": { ja: "アプリ", en: "App" },
  "type_workflow": { ja: "自動化", en: "Auto" },
  "col_phase": { ja: "進捗", en: "PROGRESS" },
  "delete_project_confirm": { ja: "このプロジェクトを削除しますか？", en: "Delete this project?" },
  "memo": { ja: "メモ", en: "Notes" },
  "memo_placeholder": { ja: "このフェーズのメモを書いてください...", en: "Write notes for this phase..." },

  // Token
  "token_usage": { ja: "トークン消費", en: "Token Usage" },
  "token_limit": { ja: "トークン上限", en: "Token Limit" },
  "token_warning": { ja: "トークン上限の80%に達しました", en: "Reached 80% of token limit" },
  "token_exceeded": { ja: "トークン上限超過（残りノードをスキップ）", en: "Token limit exceeded (remaining nodes skipped)" },
  "token_total": { ja: "合計トークン", en: "Total Tokens" },
  "token_avg_per_run": { ja: "平均トークン/実行", en: "Avg Tokens/Run" },

  // Phase status
  "phase_locked": { ja: "未開放", en: "Locked" },
  "phase_active": { ja: "進行中", en: "Active" },
  "phase_completed": { ja: "完了", en: "Completed" },

  // Skills
  "skills": { ja: "スキル", en: "Skills" },
  "skills_tools": { ja: "Skills", en: "Skills" },
  "skill_section": { ja: "スキル（知識ベース）", en: "Skills (Knowledge Base)" },
  "skill_auto": { ja: "自動", en: "Auto" },
  "skill_manual": { ja: "手動", en: "Manual" },
  "skill_add": { ja: "スキルを追加", en: "Add Skill" },
  "skill_none": { ja: "スキルなし（自動選択）", en: "No skills (auto-select)" },
  "skill_create": { ja: "+ 新規作成", en: "+ Create New" },
  "skill_save": { ja: "保存", en: "Save" },
  "skill_delete": { ja: "削除", en: "Delete" },
  "skill_name": { ja: "スキル名", en: "Skill Name" },
  "skill_desc": { ja: "説明", en: "Description" },
  "skill_category": { ja: "カテゴリ", en: "Category" },
  "skill_content": { ja: "内容（Markdown）", en: "Content (Markdown)" },
  "skill_duplicate_warning": { ja: "既存スキルと類似しています", en: "Similar to existing skill" },
  "skill_suggest": { ja: "おすすめスキル", en: "Suggested Skills" },
  "skill_no_skills": { ja: "スキルがまだありません", en: "No skills yet" },

  // Phase names（新6フェーズ）
  "phase_problem_discovery": { ja: "問題発見", en: "Problem Discovery" },
  "phase_problem_validation": { ja: "問題検証", en: "Problem Validation" },
  "phase_solution_design": { ja: "解決策設計", en: "Solution Design" },
  "phase_solution_validation": { ja: "解決策検証", en: "Solution Validation" },
  "phase_build": { ja: "実装", en: "Build" },
  "phase_launch_measure": { ja: "リリース&計測", en: "Launch & Measure" },
  // Phase names（旧8フェーズ — 後方互換）
  "phase_research": { ja: "ニーズ調査", en: "Research" },
  "phase_requirements": { ja: "要件定義", en: "Requirements" },
  "phase_design": { ja: "設計", en: "Design" },
  "phase_demand_validation": { ja: "需要検証", en: "Demand Validation" },
  "phase_ui": { ja: "UI作成", en: "UI" },
  "phase_implementation": { ja: "実装", en: "Implementation" },
  "phase_testing": { ja: "テスト", en: "Testing" },
  "phase_deployment": { ja: "デプロイ", en: "Deployment" },

  // Validation
  "validation_pass": { ja: "需要あり（検証通過）", en: "Demand validated (pass)" },
  "validation_fail": { ja: "需要なし（やり直し）", en: "No demand (fail)" },
  "validation_loop_back": { ja: "ニーズ調査に戻ります", en: "Looping back to research" },
} as const;

export type DictKey = keyof typeof dict;

export function t(key: DictKey, lang: Lang): string {
  return dict[key][lang];
}
