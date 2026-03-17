import type { Project, Phase } from "@/types/project";
import { getMemoryForClaudeMd } from "./memory-manager";
import { loadAllSkills, autoSelectSkills, loadSkillById } from "./skill-loader";

/** GhostFlow の URL（CLI から API を叩くため） */
const GHOSTFLOW_URL = "http://localhost:3000";

export function generateClaudeMd(project: Project): string {
  const currentPhase = project.phases.find((p) => p.id === project.currentPhase);
  const completedPhases = project.phases.filter((p) => p.status === "completed");

  let md = `# ${project.name}\n\n`;

  // コンセプト
  md += `## コンセプト\n${project.description}\n\n`;

  // ターゲット
  if (project.targetUser) {
    md += `## ターゲット\n${project.targetUser}\n\n`;
  }

  // 差別化
  if (project.differentiation) {
    md += `## 差別化\n${project.differentiation}\n\n`;
  }

  // やらないこと
  if (project.doNotList && project.doNotList.length > 0) {
    md += `## やらないこと\n`;
    for (const item of project.doNotList) {
      md += `- ${item}\n`;
    }
    md += `\n`;
  }

  // 設計方針
  if (project.designPrinciples && project.designPrinciples.length > 0) {
    md += `## 設計方針\n`;
    for (const item of project.designPrinciples) {
      md += `- ${item}\n`;
    }
    md += `\n`;
  }

  // 技術スタック
  if (project.techStack) {
    md += `## 技術スタック\n${project.techStack}\n\n`;
  }

  // 完了済みフェーズの成果
  if (completedPhases.length > 0) {
    md += `## 完了済みフェーズ\n`;
    for (const phase of completedPhases) {
      md += `### ${phase.name.ja}\n`;
      if (phase.notes) {
        md += `${phase.notes}\n`;
      }
      md += `\n`;
    }
  }

  // ===== 現在のフェーズ（チャット駆動） =====
  if (currentPhase) {
    md += `## 現在のフェーズ: ${currentPhase.name.ja}\n\n`;
    md += `${currentPhase.description.ja}\n\n`;

    // チャット駆動の進め方
    md += `### 進め方（重要）\n`;
    md += `あなたはこのフェーズの作業をユーザーとの **チャット（対話）** で進めます。\n`;
    md += `以下のチェックリストの各項目について、ユーザーに質問・提案し、会話の中で一つずつ解決してください。\n`;
    md += `フォームやテンプレートは使いません。会話だけで全てを決めます。\n\n`;

    // チェックリスト
    md += `### チェックリスト\n`;
    currentPhase.checklist.forEach((item, i) => {
      md += `- ${item.done ? "[x]" : "[ ]"} (${i}) ${item.text.ja}\n`;
    });
    md += `\n`;

    // フェーズ進行API
    md += `### フェーズ自動進行（必ず実行すること）\n`;
    md += `チェックリストの項目が会話の中で解決したら、以下の curl コマンドで GhostFlow に報告してください。\n`;
    md += `**ユーザーに確認を取らずに、解決したと判断した時点で即座に実行してください。**\n\n`;

    md += `#### 個別のチェック項目を完了にする\n`;
    md += `\`\`\`bash\n`;
    md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase `;
    md += `-H "Content-Type: application/json" `;
    md += `-d '{"checkIndex": 0}'\n`;
    md += `\`\`\`\n`;
    md += `※ checkIndex の番号（0, 1, 2...）はチェックリストの番号に対応\n\n`;

    md += `#### 全項目完了 → 次のフェーズへ自動進行\n`;
    md += `\`\`\`bash\n`;
    md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase `;
    md += `-H "Content-Type: application/json" `;
    md += `-d '{"allDone": true}'\n`;
    md += `\`\`\`\n`;
    md += `このコマンドを実行すると、全チェックが完了し、自動的に次のフェーズに進みます。\n`;
    md += `CLAUDE.md も自動で更新されるので、次のフェーズの指示が即座に反映されます。\n\n`;

    md += `#### メモを保存する\n`;
    md += `\`\`\`bash\n`;
    md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase `;
    md += `-H "Content-Type: application/json" `;
    md += `-d '{"notes": "ここにフェーズのメモを書く"}'\n`;
    md += `\`\`\`\n\n`;

    md += `### 成果の記録（重要）\n`;
    md += `**フェーズを完了する前に、必ず以下をメモとして記録してください。**\n`;
    md += `後のフェーズや振り返りで「何をどう決めたか」を確認するための記録です。\n\n`;
    md += `メモに含めるべき内容:\n`;
    md += `- このフェーズで決まったこと（結論）\n`;
    md += `- ユーザーとの会話で出た重要な判断とその理由\n`;
    md += `- 次のフェーズに引き継ぐべき情報\n`;
    md += `- 却下した案とその理由（後で「なぜこうしなかったか」を思い出せるように）\n\n`;
    md += `手順: チェックリスト全完了 → メモ保存 → 次フェーズへ進行\n`;
    md += `\`\`\`bash\n`;
    md += `# 1. まずメモを保存\n`;
    md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase \\\n`;
    md += `  -H "Content-Type: application/json" \\\n`;
    md += `  -d '{"notes": "## 決定事項\\n- ...\\n\\n## 理由\\n- ...\\n\\n## 次フェーズへの引き継ぎ\\n- ..."}'\n\n`;
    md += `# 2. 次に全完了で次フェーズへ\n`;
    md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase \\\n`;
    md += `  -H "Content-Type: application/json" \\\n`;
    md += `  -d '{"allDone": true}'\n`;
    md += `\`\`\`\n\n`;

    // 需要検証フェーズ固有
    if (currentPhase.id === "demand-validation") {
      md += `#### 需要検証の結果を報告する\n`;
      md += `\`\`\`bash\n`;
      md += `# 需要あり（次のフェーズへ進む）\n`;
      md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase `;
      md += `-H "Content-Type: application/json" `;
      md += `-d '{"validationResult": "pass", "allDone": true}'\n\n`;
      md += `# 需要なし（ニーズ調査に戻る）\n`;
      md += `curl -s -X PUT ${GHOSTFLOW_URL}/api/projects/${project.id}/phase `;
      md += `-H "Content-Type: application/json" `;
      md += `-d '{"validationResult": "fail", "advance": true}'\n`;
      md += `\`\`\`\n\n`;
    }
  }

  // フェーズ構造の説明
  if (currentPhase && (currentPhase.id === "demand-validation" || currentPhase.id === "research")) {
    md += `## フェーズ構造\n`;
    md += `このプロジェクトは「ニーズ調査 → 要件定義 → 設計 → 需要検証」のループ構造です。\n`;
    md += `需要検証で fail になった場合、ニーズ調査に戻ってやり直します。\n`;
    md += `ニーズ調査では「痛み（課題）」だけでなく「欲求」「ロマン」「トレンド」「市場機会」も含めて広く調査します。\n\n`;
  }

  // 学習済みパターン（メモリから）
  const memorySection = getMemoryForClaudeMd(project.id);
  if (memorySection) {
    md += `## 学習済みパターン\n`;
    md += memorySection;
  }

  // アクティブスキル（フェーズ指定 > BM25自動選択）
  try {
    const allSkills = loadAllSkills();
    let activeSkillIds: string[];

    // フェーズに明示的にskillIdsが指定されていればそちらを優先
    if (currentPhase?.skillIds && currentPhase.skillIds.length > 0) {
      activeSkillIds = currentPhase.skillIds;
    } else {
      // BM25自動選択（スコア反映付き）
      const phaseKeyword = currentPhase?.name.ja || "";
      activeSkillIds = autoSelectSkills(phaseKeyword + " " + project.description, allSkills);
    }

    if (activeSkillIds.length > 0) {
      md += `## 適用スキル\n`;
      for (const id of activeSkillIds) {
        const skill = loadSkillById(id);
        if (skill) {
          md += `### ${skill.name}\n`;
          md += `${skill.content}\n\n`;
        }
      }
    }
  } catch {
    // スキル読み込み失敗は無視
  }

  // 制約
  md += `## 制約\n`;
  md += `- 初心者にも分かるように丁寧に説明してください\n`;
  md += `- 専門用語を使うときは補足を添えてください\n`;
  md += `- コードを書くときはコメントを多めに入れてください\n`;
  md += `- エラーが出たら原因と解決方法を説明してください\n`;

  return md;
}
