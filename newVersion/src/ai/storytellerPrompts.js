/**
 * AI 说书人提示词构建。
 * 与玩家提示词(prompts.js)职责分离:这里消费的是 storytellerView(完整魔典),
 * 输出仅供 AI 说书人裁定/旁白使用,严禁泄露给任何玩家。
 *
 * 系统提示词正文来自 prompts/storyteller/system.md,可直接编辑调优。
 */
import { rulesBriefForScript } from "./prompts.js";

// Vite 在构建时把 markdown 内容内联进来
const storytellerDocs = import.meta.glob("../../prompts/storyteller/*.md", {
  eager: true, query: "?raw", import: "default"
});

const STORYTELLER_SYSTEM = (storytellerDocs["../../prompts/storyteller/system.md"] || "").trim();

/** 对说书人展示的座位号同样 1 起(与游戏界面一致) */
function seatNo(seat) {
  return seat + 1;
}

export function buildStorytellerSystemPrompt() {
  return [STORYTELLER_SYSTEM, "", rulesBriefForScript()].join("\n");
}

/** 从说书人视角构建完整魔典与局势摘要 */
export function buildGrimoireSituation(stView) {
  const lines = [
    `【局势】第 ${stView.night} 夜 / 第 ${stView.day} 个白天(${stView.phase === "night" ? "夜晚" : "白天"}),存活 ${stView.seats.filter((s) => s.alive).length}/${stView.seats.length} 人。`,
    "【魔典(完整隐藏信息,严禁泄露)】",
    ...stView.seats.map((s) => {
      const marks = [];
      if (!s.alive) marks.push("死亡");
      if (s.poisonedBy != null) marks.push("中毒");
      if (s.protectedBy != null) marks.push("受保护");
      if (s.believedRole) marks.push(`伪装身份,自认为是${s.believedRole}`);
      if (s.redHerring) marks.push("红鲱鱼");
      return `${seatNo(s.seat)}号 ${s.name}: ${s.roleName}(${s.teamLabel},${s.alignmentLabel})${marks.length ? ` [${marks.join(",")}]` : ""}`;
    })
  ];
  if (stView.onBlock && stView.onBlock.seat != null) {
    lines.push(`【处决台】${stView.seats[stView.onBlock.seat].name} (${stView.onBlock.votes}票)`);
  }
  const recent = stView.log.slice(-12);
  if (recent.length) lines.push("【近期事件】", ...recent.map((l) => `- ${l.text}`));
  return lines.join("\n");
}

/** 裁量决策提示:从合法候选中选择 */
export function storytellerDecisionPrompt(stView, decision) {
  return [
    buildGrimoireSituation(stView),
    "",
    `【当前裁定】${decision.title}`,
    decision.detail || "",
    "候选项(全部合法,请依据平衡哲学选择):",
    ...decision.options.map((o, i) => `${i}. ${o.label}${i === decision.defaultIndex ? "(默认)" : ""}`),
    "",
    '只回复 JSON: {"choice": 候选序号, "reason": "简短平衡理由"}'
  ].join("\n");
}

/** 氛围旁白提示 */
export function storytellerNarrationPrompt(stView, event) {
  const desc = event.kind === "dawn"
    ? (event.deaths && event.deaths.length
        ? `天亮了,昨晚死亡的是:${event.deaths.join("、")}。`
        : "天亮了,昨晚是平安夜。")
    : event.text || "";
  return [
    `第 ${event.day} 个白天开始。${desc}`,
    "请以说书人口吻写 1-2 句中文氛围旁白(30-60字),渲染小镇的紧张气氛,可提及死者名字,但绝不能暗示任何隐藏身份、阵营或夜间行动细节。",
    '只回复 JSON: {"narration": "旁白文本"}'
  ].join("\n");
}
