"use client";

import { GameWindowBar } from "@/components/GameWindowBar";
import { Bot, Gamepad2, Play } from "lucide-react";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/components/SupabaseProvider";
import XiaozhiAvatar from "@/components/XiaozhiAvatar";
import VoiceButton from "@/components/VoiceButton";
import { getValidationMessage } from "@/utils/inputValidation";
import { trackEvent } from "@/utils/trackEvent";
import { injectGameCSS } from "@/utils/gamePreview";

function formatAIMessage(text: string): ReactNode[] {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    if (!line.trim()) return <p key={i}>&nbsp;</p>;
    const isQuestion = /[？?]/.test(line) && !/^[✅❌⚠️▶️\-]/.test(line);
    const isRule = /^[\-·•]\s/.test(line.trim()) || /怎么玩|按.*键|点击.*屏|跳起来|躲开|分数|越来越/.test(line);
    const positiveMatch = line.match(/(好[呀啊的！!]?|不错|真棒|厉害|太好了|很好|对[！!]?\s*[，,]?|你说得[很对]+|清楚|明白了|好规则)/);
    if (isQuestion) return <p key={i} className={`ai-question ${i > 0 ? "mt-1" : ""}`}>{line}</p>;
    if (isRule) return <p key={i} className={`ai-rule ${i > 0 ? "mt-1" : ""}`}>{line}</p>;
    if (positiveMatch) {
      const start = positiveMatch.index ?? 0;
      return <p key={i} className={i > 0 ? "mt-1" : ""}>{line.slice(0, start)}<span className="ai-positive">{positiveMatch[0]}</span>{line.slice(start + positiveMatch[0].length)}</p>;
    }
    return <p key={i} className={i > 0 ? "mt-1" : ""}>{line}</p>;
  });
}

interface DesignData {
  game_name?: string;
  game_rules?: string[];
  design_reason?: string;
  design_image?: string;
  ai_prompt?: string;
  image_history?: { url: string; prompt: string }[];
}

interface Props { userId: string; }

interface Conversation {
  id: string;
  title: string;
  has_game: boolean;
  message_count: number;
  updated_at: string;
}

interface GameSnapshot {
  id: string;
  conversation_id: string | null;
  created_at: string;
}

type HistoryChoice = { kind: "conversation"; row: Conversation } | { kind: "snapshot"; row: GameSnapshot };
type ChatLine = { role: string; content: string };

async function readHistory<T>(path: string, signal: AbortSignal): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("未登录");
  const response = await fetch("/api/student/" + path, {
    headers: { Authorization: `Bearer ${session.access_token}` }, signal, cache: "no-store",
  });
  if (!response.ok) throw new Error("读取历史记录失败");
  return response.json();
}

export default function ModuleCreate({ userId }: Props) {
  const router = useRouter();
  const [designData, setDesignData] = useState<DesignData | null>(null);
  const [designLoaded, setDesignLoaded] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [rawMessages, setRawMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [htmlCode, setHtmlCode] = useState("");
  const [liveCode, setLiveCode] = useState("");
  const [isCoding, setIsCoding] = useState(false);
  const [viewMode, setViewMode] = useState<"code" | "game">("code");
  const [gameStarted, setGameStarted] = useState(false);
  const [gameTitle, setGameTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [currentConvId, setCurrentConvId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const lastInputMethod = useRef<"text" | "voice">("text");

  // 左侧栏状态
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [gameHistory, setGameHistory] = useState<GameSnapshot[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingGames, setLoadingGames] = useState(true);
  const [indexError, setIndexError] = useState(false);
  const [gamesError, setGamesError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [opening, setOpening] = useState(false);
  const [failedChoice, setFailedChoice] = useState<HistoryChoice | null>(null);
  const selected = useRef(false);
  const fromDesign = useRef(false);
  const selectionRequest = useRef<AbortController | null>(null);
  const memoryKey = "classroom:last-conversation:" + userId;
  const restoring = opening || !!failedChoice || (loadingHistory && !selected.current);
  function remember(id: string) {
    try { sessionStorage.setItem(memoryKey, id); } catch { /* Tab storage is optional. */ }
  }
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 加载设计数据（带请求去重）
  const designLoadingRef = useRef(false);
  const loadDesign = async () => {
    if (designLoadingRef.current) return;
    designLoadingRef.current = true;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) return;
      const res = await fetch("/api/student/tasks?task_id=1-1", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const tasks = await res.json();
        if (tasks.length > 0) {
          const task = tasks[0];
          let aiPrompt = "";
          let imageHistory: { url: string; prompt: string }[] = [];
          try {
            const info = JSON.parse(task.design_reason || "{}");
            aiPrompt = info.ai_prompt || "";
            imageHistory = info.image_history || [];
          } catch (err) { console.error(err); }
          setDesignData({
            game_name: task.game_name,
            game_rules: task.game_rules || [],
            design_reason: task.design_reason,
            design_image: task.design_image,
            ai_prompt: aiPrompt,
            image_history: imageHistory,
          });
          if (task.game_name) setGameTitle(current => current || task.game_name);
        }
      }
    } catch (err) { console.error(err); } finally { setDesignLoaded(true); designLoadingRef.current = false; }
  };

  // 当组件挂载时并行加载所有数据
  useEffect(() => {
    const loadAllData = async () => {
      // 优先从 localStorage 读取（从构思阶段跳转过来时）
      const cachedData = localStorage.getItem("designData");
      if (cachedData) {
        try {
          const task = JSON.parse(cachedData);
          let aiPrompt = "";
          let imageHistory: { url: string; prompt: string }[] = [];
          try {
            const info = JSON.parse(task.design_reason || "{}");
            aiPrompt = info.ai_prompt || "";
            imageHistory = info.image_history || [];
          } catch (err) { console.error(err); }
          setDesignData({
            game_name: task.game_name,
            game_rules: task.game_rules || [],
            design_reason: task.design_reason,
            design_image: task.design_image,
            ai_prompt: aiPrompt,
            image_history: imageHistory,
          });
          if (task.game_name) setGameTitle(task.game_name);
          fromDesign.current = true;
          remember("new");
          setDesignLoaded(true);
          localStorage.removeItem("designData");
        } catch (err) { console.error(err); }
      } else {
        await loadDesign();
      }

    };
    void loadAllData();
  }, []);

  // Nothing in the conversation index depends on the design form or past game versions.
  useEffect(() => {
    const request = new AbortController();
    setLoadingHistory(true);
    setLoadingGames(true);
    setIndexError(false);
    setGamesError(false);
    readHistory<Conversation[]>("sessions?view=summary", request.signal).then(rows => {
      if (request.signal.aborted) return;
      setConversations(rows);
      if (selected.current || fromDesign.current) return;
      let last: string | null = null;
      try { last = sessionStorage.getItem(memoryKey); } catch { /* Resume from the newest entry. */ }
      if (last === "new") return;
      const resume = rows.find(row => row.id === last) ?? rows.find(row => row.has_game || row.message_count > 0) ?? rows[0];
      if (resume) void openHistory({ kind: "conversation", row: resume });
    }).catch(() => { if (!request.signal.aborted) setIndexError(true); })
      .finally(() => { if (!request.signal.aborted) setLoadingHistory(false); });
    readHistory<GameSnapshot[]>("game-snapshots?view=summary", request.signal).then(rows => {
      if (!request.signal.aborted) setGameHistory(rows);
    }).catch(() => { if (!request.signal.aborted) setGamesError(true); })
      .finally(() => { if (!request.signal.aborted) setLoadingGames(false); });
    return () => request.abort();
  }, [memoryKey, historyAttempt]);

  useEffect(() => () => selectionRequest.current?.abort(), []);

  // 根据设计数据生成初始消息
  useEffect(() => {
    if (!designLoaded || selected.current) return;
    const rulesText = (designData?.game_rules || []).filter(r => r.trim());
    if (designData?.game_name) {
      // 构建包含设计信息的欢迎消息
      let welcomeContent = `你好！我是小智老师 🤖✨\n\n我看到你在构思阶段设计了一个游戏！\n\n`;
      welcomeContent += `  游戏名称：${designData.game_name}\n`;
      if (rulesText.length > 0) {
        welcomeContent += `\n  你的规则：\n`;
        rulesText.forEach((r, i) => { welcomeContent += `规则${i + 1}：如果${r}\n`; });
      }
      if (designData.ai_prompt) {
        welcomeContent += `\n  你描述的画面：${designData.ai_prompt}\n`;
      }
      welcomeContent += `\n很好！我现在就根据你的设计来制作这个游戏！点击「  自动生成」让我开始吧。`;

      const welcome = { role: "assistant", content: welcomeContent };
      setMessages([welcome]);
      setRawMessages([welcome]);
    } else {
      const welcome = { role: "assistant", content: "你好！我是小智老师 🤖✨\n\n你想创作什么类型的游戏呢？告诉我你的想法吧！" };
      setMessages([welcome]);
      setRawMessages([welcome]);
    }
  }, [designLoaded, designData]);

  // Feedback belongs in the introductory conversation, never inside a restored transcript.
  useEffect(() => {
    if (!designLoaded || loadingHistory || indexError || selected.current) return;
    const request = new AbortController();
    const loadPeerReviews = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) return;

        const res = await fetch("/api/student/peer-reviews?mode=my_reviews", {
          signal: request.signal,
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;

        const reviews = await res.json();
        if (!reviews || reviews.length === 0) return;

        if (selected.current || request.signal.aborted) return;

        // 构建评价摘要消息
        let reviewMsg = `  同学们对你的游戏评价来了！共 ${reviews.length} 条评价：\n\n`;
        reviews.forEach((r: any, i: number) => {
          reviewMsg += `【评价 ${i + 1}】\n`;
          reviewMsg += `  好玩之处：${r.q1_enjoy}\n`;
          reviewMsg += `  改进建议：${r.q2_suggestion}\n`;
          if (r.q3_bug) reviewMsg += `  发现问题：${r.q3_bug}\n`;
          reviewMsg += `\n`;
        });
        reviewMsg += `根据这些评价，你可以继续修改游戏。点击「  自动生成」或直接告诉我你想怎么改！`;

        const reviewAssistantMsg = { role: "assistant", content: reviewMsg };

        // 等待 welcome 消息设置完成后再追加
        setMessages((prev) => {
          // 避免重复添加
          if (prev.some(m => m.content.includes("同学们对你的游戏评价来了"))) return prev;
          return [...prev, reviewAssistantMsg];
        });
        setRawMessages((prev) => {
          if (prev.some(m => m.content.includes("同学们对你的游戏评价来了"))) return prev;
          return [...prev, reviewAssistantMsg];
        });
      } catch (err) { if (!request.signal.aborted) console.error("加载同伴评价失败:", err); }
    };
    void loadPeerReviews();
    return () => request.abort();
  }, [designLoaded, loadingHistory, indexError]);

  const extractHtmlCode = (content: string): string => {
    // 1. 匹配 ```html ... ```（贪婪匹配最大的代码块）
    const htmlFence = /```html\s*\n([\s\S]*?)```/gi;
    const allMatches: string[] = [];
    let m;
    while ((m = htmlFence.exec(content)) !== null) {
      if (m[1].trim().length > 50) allMatches.push(m[1].trim());
    }
    // 取最长的代码块（最可能是完整游戏代码）
    if (allMatches.length > 0) {
      allMatches.sort((a, b) => b.length - a.length);
      return allMatches[0];
    }

    // 2. 匹配 ``` ... ``` (包含HTML标签)
    const anyFence = /```\s*\n([\s\S]*?)```/g;
    while ((m = anyFence.exec(content)) !== null) {
      if (m[1].includes("<") && m[1].trim().length > 50) return m[1].trim();
    }

    // 3. 匹配没有闭合的 ```html (流式传输中可能未闭合)
    const unclosedHtml = /```html\s*\n([\s\S]*)/i;
    m = content.match(unclosedHtml);
    if (m && m[1].length > 100) return m[1].trim();

    // 4. 匹配 <!DOCTYPE 或 <html 到 </html>
    if (content.includes("<!DOCTYPE") || content.includes("<html")) {
      const start = content.indexOf("<!DOCTYPE") !== -1 ? content.indexOf("<!DOCTYPE") : content.indexOf("<html");
      const end = content.lastIndexOf("</html>");
      if (start !== -1 && end !== -1) return content.substring(start, end + 7);
      // 如果没有</html>，取到末尾
      if (start !== -1) return content.substring(start);
    }

    // 5. 匹配包含<canvas或<script的代码块
    if (content.includes("<canvas") || content.includes("<script")) {
      const start = Math.max(
        content.indexOf("<canvas"),
        content.indexOf("<script"),
        content.indexOf("<div")
      );
      if (start > 0) {
        const end = content.lastIndexOf("</html>");
        if (end !== -1) return content.substring(start, end + 7);
        return content.substring(start);
      }
    }

    return "";
  };

  const extractTextOnly = (content: string): string => {
    let text = content
      // 移除代码块（各种格式）
      .replace(/```html\s*\n[\s\S]*?```/gi, "")
      .replace(/```html[\s\S]*?```/gi, "")
      .replace(/```\s*\n[\s\S]*?```/g, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/```[\s\S]*/g, "")
      .replace(/`[^`]+`/g, "")
      // 移除完整HTML文档
      .replace(/<!DOCTYPE[\s\S]*?<\/html>/gi, "")
      .replace(/<html[\s\S]*?<\/html>/gi, "")
      // 移除HTML标签和内容
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<canvas[\s\S]*?<\/canvas>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[a-z][\s\S]*?\/?>/gi, "")
      // 移除代码修改指令和相关文本
      .replace(/请基于以下当前游戏代码进行修改[，,]输出完整的HTML代码[：:]/g, "")
      .replace(/请基于以下.*?代码.*?修改/g, "")
      .replace(/输出完整的HTML代码/g, "")
      .replace(/```html/g, "")
      .replace(/```/g, "")
      // 移除markdown格式
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\[.*?\]\(.*?\)/g, "")
      // 清理空白
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^\s*[\r\n]/gm, "")
      .trim();

    // 如果清理后只剩空白或太短，返回空
    if (text.length < 2) return "";
    // 截断过长的消息（超过500字符）
    if (text.length > 500) {
      text = text.substring(0, 500) + "...";
    }
    return text;
  };

  // 检查消息是否包含代码
  const hasCode = (content: string): boolean => {
    return /```/.test(content) || /<html|<!DOCTYPE|<canvas|<script/i.test(content);
  };

  function startNew() {
    selectionRequest.current?.abort();
    selected.current = true;
    remember("new");
    setOpening(false);
    setFailedChoice(null);
    setCurrentConvId(null);
    setMessages([]);
    setRawMessages([]);
    setHtmlCode("");
    setLiveCode("");
    setGameStarted(false);
    setGameTitle(designData?.game_name ?? "");
  }

  async function openHistory(choice: HistoryChoice) {
    if (sendingRef.current) return;
    selected.current = true;
    selectionRequest.current?.abort();
    const request = new AbortController();
    selectionRequest.current = request;
    setOpening(true);
    setGameTitle(designData?.game_name ?? "");
    setFailedChoice(null);
    setCurrentConvId(null);
    setMessages([]);
    setRawMessages([]);
    setHtmlCode("");
    setLiveCode("");
    setGameStarted(false);
    const conversation = choice.kind === "conversation" ? choice.row.id : choice.row.conversation_id;
    const source = choice.kind === "conversation" ? "sessions" : "game-snapshots";
    try {
      const [game, lines] = await Promise.all([
        readHistory<{ html_code: string | null }>(source + "?id=" + encodeURIComponent(choice.row.id), request.signal),
        conversation ? readHistory<ChatLine[]>("messages?session_id=" + encodeURIComponent(conversation), request.signal) : [],
      ]);
      if (request.signal.aborted) return;
      const html = game.html_code ?? "";
      setRawMessages(lines.map(({ role, content }) => ({ role, content })));
      setMessages(lines.map(({ role, content }) => ({ role, content: role === "assistant" ? extractTextOnly(content) : content })));
      setHtmlCode(html);
      setLiveCode(html);
      setViewMode(html ? "game" : "code");
      setCurrentConvId(conversation);
      const title = choice.kind === "conversation" ? choice.row.title : conversations.find(row => row.id === conversation)?.title;
      if (title && title !== "新对话") setGameTitle(title);
      remember(conversation ?? "new");
    } catch {
      if (!request.signal.aborted) setFailedChoice(choice);
    } finally {
      if (!request.signal.aborted) setOpening(false);
    }
  }

  // 轮询队列状态
  const pollQueueStatus = async (): Promise<void> => {
    try {
      const res = await fetch("/api/queue-status");
      if (res.ok) {
        const status = await res.json();
        const { queueLength, running } = status;
        if (queueLength > 0) {
          setLiveCode(`//   排队中...\n// 前方还有 ${queueLength} 人等待\n// 正在生成 ${running} 个游戏\n\n请耐心等待`);
        }
      }
    } catch (err) { console.error(err); }
  };

  // 自动生成游戏（MIMO 蓝图生成 - 带排队提示）
  const handleAutoGenerate = async () => {
    if (!designData?.game_name || restoring || sendingRef.current) return;

    const imageUrl = selectedImage || designData?.design_image || null;

    selected.current = true;
    sendingRef.current = true;
    setLoading(true);
    setViewMode("code");
    setLiveCode("//   正在排队...\n\n请稍候...");
    setIsCoding(true);
    trackEvent("auto_generate_start", currentConvId || undefined, { gameName: designData.game_name });

    // 添加用户消息
    setMessages((prev) => [...prev, { role: "user", content: `请帮我制作游戏"${designData.game_name}"` }]);

    // 启动队列状态轮询
    const queuePollTimer = setInterval(pollQueueStatus, 2000);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      setLiveCode("//   正在分析设计图...\n// 生成视觉蓝图中...\n\n请稍候...");

      const res = await fetch("/api/ai/blueprint-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ imageUrl, gameName: designData.game_name, rules: designData.game_rules }),
      });

      clearInterval(queuePollTimer);

      const data = await res.json();

      if (res.ok && data.code) {
        // 模拟流式显示：分块显示代码
        const codeLines = data.code.split("\n");
        const chunkSize = 10;
        for (let i = 0; i < codeLines.length; i += chunkSize) {
          const chunk = codeLines.slice(0, i + chunkSize).join("\n");
          setLiveCode(chunk);
          if (i + chunkSize < codeLines.length) {
            await new Promise(r => setTimeout(r, 50));
          }
        }

        setIsCoding(false);
        setHtmlCode(data.code);
        setLiveCode(data.code);
        setViewMode("game");
        setMessages((prev) => [...prev, { role: "assistant", content: `  游戏"${designData.game_name}"已生成完成！\n\n请在右侧预览区查看。` }]);
        setRawMessages((prev) => [...prev, { role: "assistant", content: `\`\`\`html\n${data.code}\n\`\`\`` }]);
      } else if (res.status === 429) {
        setIsCoding(false);
        setLiveCode("//   AI服务繁忙，请稍后重试");
        setMessages((prev) => [...prev, { role: "assistant", content: "  AI服务繁忙，请稍后再试。" }]);
      } else {
        throw new Error(data.error || "未能生成代码");
      }
    } catch (e: any) {
      clearInterval(queuePollTimer);
      setIsCoding(false);
      setLiveCode(`// 生成失败：${e.message}`);
      setMessages((prev) => [...prev, { role: "assistant", content: `  生成失败：${e.message}` }]);
    } finally {
      clearInterval(queuePollTimer);
      setLoading(false); sendingRef.current = false;
    }
  };

  // 图片生代码（使用MIMO图片理解）
  const handleImageToCode = async () => {
    const imageUrl = selectedImage || designData?.design_image;
    if (!imageUrl || restoring || sendingRef.current) return;

    selected.current = true;
    sendingRef.current = true;
    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", content: "  请根据设计图生成游戏代码" }]);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      const res = await fetch("/api/ai/image-to-code", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ imageUrl }),
      });

      const data = await res.json();
      if (res.ok && data.code) {
        setHtmlCode(data.code);
        setLiveCode(data.code);
        setViewMode("code");
        const promptMsg = data.prompt ? `\n\n  图片分析：${data.prompt}` : "";
        setMessages((prev) => [...prev, { role: "assistant", content: `  已根据设计图生成游戏代码！${promptMsg}\n\n请查看右侧预览区。` }]);
        setRawMessages((prev) => [...prev, { role: "assistant", content: data.code }]);
      } else {
        setMessages((prev) => [...prev, { role: "assistant", content: `生成失败：${data.error || "请重试"}` }]);
      }
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: "assistant", content: `生成失败：${e.message}` }]);
    } finally {
      setLoading(false);
      sendingRef.current = false;
    }
  };

  const handleSendWithContent = async (content: string) => {
    if (!content.trim() || restoring || sendingRef.current) return;

    // 输入验证
    const recentUserMessages = messages.filter(m => m.role === "user").map(m => m.content);
    const validationError = getValidationMessage(content, recentUserMessages);
    if (validationError) {
      alert(validationError);
      return;
    }

    selected.current = true;
    sendingRef.current = true;
    const userMsgObj = { role: "user", content };
    const newRaw = [...rawMessages, userMsgObj];
    setMessages([...messages, userMsgObj]);
    setRawMessages(newRaw);
    setLoading(true);
    setInput("");

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) return;
      let convId = currentConvId;
      if (!convId) {
        const convRes = await fetch("/api/student/sessions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ title: designData?.game_name || "新对话" }) });
        if (convRes.ok) {
          const conv = await convRes.json();
          convId = conv.id;
          setCurrentConvId(conv.id);
          remember(conv.id);
          setConversations(prev => [{ id: conv.id, title: conv.title, updated_at: conv.updated_at, has_game: false, message_count: 0 }, ...prev]);
        }
      }
      if (!convId) {
        alert("无法创建对话会话，请检查网络后重试");
        return;
      }
      const method = lastInputMethod.current;
      lastInputMethod.current = "text"; // 重置
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: newRaw.map((m) => ({ role: m.role, content: m.content })), currentCode: htmlCode || undefined, sessionId: convId, inputMethod: method }),
        signal: AbortSignal.timeout(120000), // 2分钟超时
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert("请求失败：" + (err.error || `HTTP ${res.status}`));
        setLoading(false); sendingRef.current = false; return;
      }
      await processStream(res, convId);
    } catch (e: any) {
      console.error("发送失败:", e);
      if (e.name === "TimeoutError" || e.name === "AbortError") {
        alert("AI回复超时，请稍后重试");
      } else {
        alert("发送失败：" + (e.message || "未知错误"));
      }
    } finally { setLoading(false); sendingRef.current = false; }
  };

  const handleSend = async () => { if (input.trim()) await handleSendWithContent(input.trim()); };

  const processStream = async (res: Response, conversationId: string) => {
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let assistantContent = "";
    let fenceCount = 0;
    let lastDisplayLen = 0;
    let hasError = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n");
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") continue;
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            console.error("AI Error:", parsed.error);
            setMessages((prev) => [...prev, { role: "assistant", content: `  ${parsed.error}` }]);
            hasError = true;
            return;
          }
          if (parsed.content) {
            assistantContent += parsed.content;
            const fenceMatches = parsed.content.match(/```/g);
            if (fenceMatches) fenceCount += fenceMatches.length;
            const inCodeBlock = fenceCount % 2 !== 0;
            if (inCodeBlock) {
              // 在代码块内：只更新代码预览，不更新聊天
              setIsCoding(true);
              setViewMode("code");
              const code = extractHtmlCode(assistantContent);
              if (code) setLiveCode(code);
            } else {
              // 在代码块外：更新聊天显示（仅文字）
              const textOnly = extractTextOnly(assistantContent);
              if (textOnly && textOnly.length - lastDisplayLen > 20) {
                lastDisplayLen = textOnly.length;
                setMessages((prev) => { const msgs = [...prev]; const lastIdx = msgs.length - 1; if (lastIdx >= 0 && msgs[lastIdx].role === "assistant" && (msgs[lastIdx] as any)._s) { msgs[lastIdx] = { role: "assistant", content: textOnly, _s: true } as any; } else { msgs.push({ role: "assistant", content: textOnly, _s: true } as any); } return msgs; });
              }
            }
          }
        } catch (err) { console.error(err); }
      }
    }

    if (hasError) return;

    setIsCoding(false);
    const finalCode = extractHtmlCode(assistantContent);
    const finalText = extractTextOnly(assistantContent);

    // 验证代码完整性：必须包含关键结构
    const isCodeComplete = finalCode
      && finalCode.includes("</html>")
      && (finalCode.includes("requestAnimationFrame") || finalCode.includes("setInterval"))
      && finalCode.includes("addEventListener")
      && finalCode.length > 500;

    // 显示最终消息
    const displayText = finalText || (isCodeComplete ? "  游戏代码已生成，请查看右侧预览区！" : finalCode ? "  代码不完整，正在补全..." : "  AI暂时无法回复，请稍后重试");
    setMessages((prev) => { const msgs = [...prev]; const lastIdx = msgs.length - 1; if (lastIdx >= 0 && msgs[lastIdx].role === "assistant" && (msgs[lastIdx] as any)._s) { msgs[lastIdx] = { role: "assistant", content: displayText }; } else { msgs.push({ role: "assistant", content: displayText }); } return msgs; });
    setRawMessages((prev) => [...prev, { role: "assistant", content: assistantContent }]);
    if (isCodeComplete) {
      setHtmlCode(finalCode);
      setLiveCode(finalCode);
      setViewMode("game");
      setGameStarted(false);
      // 保存HTML代码到对话
      if (conversationId) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          if (token) {
            await fetch("/api/student/sessions", {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ id: conversationId, html_code: finalCode }),
            });
          }
        } catch (err) { console.error(err); }
      }
    }
  };

  const handleUpload = async () => {
    if (!htmlCode || !gameTitle.trim()) return;
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) return;

      // 保存到 projects 表
      const projRes = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ game_title: gameTitle.trim(), html_code: htmlCode }) });

      if (!projRes.ok) {
        const err = await projRes.json().catch(() => ({}));
        alert("上传失败：" + (err.error || "未知错误"));
        setSaving(false);
        return;
      }

      // 分享到 shared_items 表（供同伴互评）
      const shareRes = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversation_id: currentConvId || null, game_title: gameTitle.trim(), html_code: htmlCode }),
      });

      if (!shareRes.ok) {
        const shareErr = await shareRes.json().catch(() => ({}));
        console.error("分享到同伴互评失败:", shareErr);
        // 分享失败不影响上传，继续跳转
      }

      trackEvent("game_upload", currentConvId || undefined, { title: gameTitle, codeLength: htmlCode.length });
      // 跳转到同伴互评
      localStorage.setItem("gotoModule", "showcase");
      window.location.href = "/student?module=showcase";
    } catch (e: any) { alert("上传异常：" + e.message); } finally { setSaving(false); }
  };

  const handleDownload = () => {
    if (!htmlCode) return;
    trackEvent("game_download", currentConvId || undefined, { title: gameTitle, codeLength: htmlCode.length });
    const blob = new Blob([htmlCode], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${gameTitle || "游戏"}.html`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  const deleteConversation = async (convId: string) => {
    if (!confirm("确定删除这个对话？")) return;
    setDeletingId(convId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) return;
      const response = await fetch("/api/student/sessions", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: convId }) });
      if (!response.ok) { alert("删除失败，请重试"); return; }
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (convId === currentConvId) startNew();
    } catch (err) { console.error(err); } finally { setDeletingId(null); }
  };

  const handleRename = async (convId: string) => {
    if (!renameValue.trim()) { setRenamingId(null); return; }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token; if (!token) return;
      await fetch("/api/student/sessions", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: convId, title: renameValue.trim() }) });
      setConversations((prev) => prev.map((c) => c.id === convId ? { ...c, title: renameValue.trim() } : c));
    } catch (err) { console.error(err); } finally { setRenamingId(null); }
  };

  useEffect(() => {
    const log = messagesEndRef.current?.parentElement;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages]);

  return (
    <div className="create-workspace grid grid-cols-[minmax(148px,.46fr)_minmax(0,1fr)_minmax(0,1.25fr)] gap-3 max-lg:grid-cols-1">
      {/* 左侧导航栏 */}
      <aside className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2.5">
          <span className="text-xs font-semibold text-zinc-600">我的对话</span>
          <button disabled={loading} onClick={startNew}
            className="rounded-md px-1.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100">+ 新对话</button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {loadingHistory ? <p className="text-gray-400 text-center py-2 text-xs">加载中...</p> : indexError ? <button onClick={() => setHistoryAttempt(n => n + 1)}>重新加载对话列表</button> : conversations.length === 0 ? <p className="text-gray-400 text-center py-2 text-xs">暂无对话</p> : (
            <div className="space-y-0.5">
              {conversations.map((conv) => (
                <div key={conv.id} className={`flex items-center rounded-lg transition group ${currentConvId === conv.id ? "bg-indigo-100 text-indigo-700" : "hover:bg-gray-100 text-gray-600"}`}>
                  <div className="flex-1 min-w-0 px-2 py-1.5">
                    {renamingId === conv.id ? (
                      <input autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)} onBlur={() => handleRename(conv.id)} onKeyDown={(e) => { if (e.key === "Enter") handleRename(conv.id); if (e.key === "Escape") setRenamingId(null); }} onClick={(e) => e.stopPropagation()} className="w-full text-xs px-1 py-0.5 border border-indigo-300 rounded outline-none" />
                    ) : (
                      <button type="button" disabled={loading} onClick={() => { trackEvent("load_conversation", conv.id, { title: conv.title, hasGame: conv.has_game }); void openHistory({ kind: "conversation", row: conv }); }} className="block w-full text-left">
                        <span className="block text-xs font-medium truncate">{conv.has_game ? "🎮 " : "📝 "}{conv.title}</span>
                        <span className="block text-[10px] text-gray-400">{conv.message_count} 条</span>
                      </button>
                    )}
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); setRenamingId(conv.id); setRenameValue(conv.title); }} className="text-gray-300 hover:text-indigo-500 p-1 transition opacity-0 group-hover:opacity-100" title="重命名">✏️</button>
                  <button onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id); }} disabled={opening || loading || deletingId === conv.id} className="text-gray-300 hover:text-red-500 p-1 transition opacity-0 group-hover:opacity-100" title="删除">🗑️</button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="border-t border-zinc-100 mx-2" />
        <div className="px-3 py-2 text-xs font-semibold text-zinc-600">历史游戏</div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {loadingGames ? <p className="text-center text-xs">正在读取历史游戏…</p> : gamesError ? <button onClick={() => setHistoryAttempt(n => n + 1)}>重新加载历史游戏</button> : gameHistory.length === 0 ? <p className="text-[10px] text-gray-400 text-center py-2">还没有生成游戏</p> : gameHistory.map((snap) => (
            <button type="button" key={snap.id} disabled={loading} onClick={() => void openHistory({ kind: "snapshot", row: snap })} className="block w-full px-2 py-1.5 rounded-lg text-left hover:bg-gray-100 text-gray-600 transition">
              <span className="block text-xs font-medium truncate">🎮 游戏</span>
            </button>
          ))}
        </div>
      </aside>

      {/* 中间：对话 */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="workspace-panel-heading flex min-h-[52px] items-center gap-2 px-4 py-2">
          <Bot size={22} className="shrink-0 text-indigo-600" aria-hidden="true" />
          <h2 className="shrink-0 font-bold">小智老师</h2>
          {designData?.game_name && <span className="truncate rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs text-zinc-600">{designData.game_name}</span>}
          <button onClick={handleAutoGenerate} disabled={loading || restoring || !designData?.game_name} className="btn-secondary ml-auto shrink-0 disabled:opacity-50">自动生成</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 设计图展示 - 始终显示 */}
          {designLoaded && designData && (designData.design_image || (designData.image_history && designData.image_history.length > 0)) && (
            <div className="flex justify-start">
              <div className="max-w-[85%] bg-indigo-50 rounded-2xl rounded-bl-md p-3 border border-indigo-200">
                <p className="text-sm font-bold text-indigo-700 mb-2">  你在构思阶段的设计</p>
                {/* AI生成的图片历史 - 可选择 */}
                {designData.image_history && designData.image_history.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs text-indigo-600 mb-1.5">点击选择一张作为游戏画面：</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {designData.image_history.map((img: any, i: number) => (
                        <button key={i} onClick={() => setSelectedImage(img.url)}
                          className={`flex-shrink-0 w-24 h-16 rounded-lg border-2 overflow-hidden transition ${selectedImage === img.url ? "border-indigo-500 ring-2 ring-indigo-300" : "border-indigo-200 hover:border-indigo-400"}`}>
                          <img
                            src={img.url}
                            alt={`v${i + 1}`}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='64' fill='%23e5e7eb'%3E%3Crect width='96' height='64'/%3E%3Ctext x='48' y='32' text-anchor='middle' dy='.3em' fill='%239ca3af' font-size='11'%3E已过期%3C/text%3E%3C/svg%3E";
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* 选中的图片大图 */}
                {selectedImage && (
                  <div className="mb-2">
                    <p className="text-xs text-indigo-600 mb-1">已选择：</p>
                    <img
                      src={selectedImage}
                      alt="选中的设计图"
                      className="w-full max-w-sm rounded-lg border border-indigo-200"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                        setSelectedImage(null);
                      }}
                    />
                  </div>
                )}
                {/* 单张设计图（如果没有历史） */}
                {!designData.image_history?.length && designData.design_image && (
                  <img
                    src={designData.design_image}
                    alt="设计图"
                    className="w-full max-w-xs rounded-lg border border-indigo-200 mb-2"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                )}
                {/* AI描述 */}
                {designData.ai_prompt && (
                  <p className="text-xs text-indigo-600 mt-1">  AI描述：{designData.ai_prompt}</p>
                )}
              </div>
            </div>
          )}
          {opening && <p role="status" className="text-sm">正在打开对话和游戏…</p>}
          {failedChoice && <div role="alert" className="text-sm">未能打开这条记录。 <button className="btn-secondary" onClick={() => void openHistory(failedChoice)}>重试</button></div>}
          {messages.map((msg, i) => {
            // 所有消息都提取纯文本，跳过空消息
            const displayContent = extractTextOnly(msg.content);
            if (!displayContent) return null;

            return (
              <div key={`${i}-${msg.content.length}`} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                {msg.role === "assistant" && (
                  <div className="w-14 h-14 flex-shrink-0 mr-3 mt-1">
                    <XiaozhiAvatar state={i === messages.length - 1 && loading ? "thinking" : i === messages.length - 1 && htmlCode ? "success" : "idle"} />
                  </div>
                )}
                <div className={msg.role === "user" ? "chat-bubble-user" : "chat-bubble-ai max-w-[75%]"}>
                  {msg.role === "assistant" ? formatAIMessage(displayContent) : displayContent.split("\n").map((line, j) => <p key={j} className={j > 0 ? "mt-1" : ""}>{line}</p>)}
                </div>
              </div>
            );
          })}
          {loading && !isCoding && (
            <div className="flex justify-start">
              <div className="w-14 h-14 flex-shrink-0 mr-3 mt-1"><XiaozhiAvatar state="thinking" /></div>
              <div className="chat-bubble-ai"><span className="animate-pulse">小智老师正在思考...</span></div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
        <div className="border-t border-zinc-200 bg-zinc-50 p-4">
          <div className="flex gap-2">
            <VoiceButton onResult={(text) => { setInput(text); lastInputMethod.current = "voice"; }} />
            <input aria-label="给小智老师的消息" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && handleSend()} placeholder="告诉小智老师，你想怎样修改游戏" className="input-field flex-1" disabled={loading} />
            <button onClick={handleSend} disabled={loading || restoring || !input.trim()} className="btn-primary disabled:opacity-50">发送</button>
          </div>
        </div>
      </section>

      {/* 右侧：预览 */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <GameWindowBar title="游戏预览" />
        <div className="space-y-2 border-b border-zinc-200 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-gray-100 rounded-lg p-0.5 flex-shrink-0">
              <button onClick={() => { setViewMode("code"); trackEvent("view_code", currentConvId || undefined, { codeLength: htmlCode.length }); }} className={`px-3 py-1.5 rounded-md text-sm font-medium transition whitespace-nowrap ${viewMode === "code" ? "bg-white shadow" : "text-gray-500"}`}>代码</button>
              <button onClick={() => { setViewMode("game"); trackEvent("view_game", currentConvId || undefined); }} className={`px-3 py-1.5 rounded-md text-sm font-medium transition whitespace-nowrap ${viewMode === "game" ? "bg-white shadow" : "text-gray-500"}`}>游戏</button>
            </div>
            <span className="text-sm text-gray-400 flex-shrink-0">{htmlCode ? `${htmlCode.split("\n").length}行` : ""}</span>
            <div className="flex-1" />
            <button onClick={handleUpload} disabled={!htmlCode || !gameTitle.trim() || saving} className="bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 flex-shrink-0">{saving ? "..." : "上传"}</button>
            <button onClick={handleDownload} disabled={!htmlCode} className="btn-secondary disabled:opacity-50">下载</button>
          </div>
          <div className="flex items-center gap-2">
            <input value={gameTitle} onChange={(e) => setGameTitle(e.target.value)} placeholder="输入游戏名称" className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm outline-none" />
            <VoiceButton onResult={(text) => setGameTitle((prev) => prev + text)} />
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {viewMode === "code" ? (
            <div className="h-full p-4">
              {isCoding || liveCode || htmlCode ? (
                <div className="h-full bg-gray-900 rounded-2xl overflow-hidden flex flex-col">
                  <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 border-b border-gray-700">
                    <div className={`w-2.5 h-2.5 rounded-full ${isCoding ? "bg-green-400 animate-pulse" : "bg-gray-500"}`} />
                    <span className="text-gray-400 text-xs font-mono">{isCoding ? "正在编写..." : "game.html"}</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 font-mono text-xs">
                    {(liveCode || htmlCode).split("\n").map((line, i) => <div key={i} className="flex"><span className="text-gray-600 w-8 text-right mr-3">{i + 1}</span><span className="text-gray-300">{line}</span></div>)}
                  </div>
                </div>
              ) : <div className="game-empty h-full rounded-lg"><div><Gamepad2 size={38} aria-hidden="true" /><p>和小智老师对话后，游戏代码会显示在这里</p></div></div>}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center p-2 overflow-hidden">
              {htmlCode ? (gameStarted ? (
                <iframe
                  title="我的游戏试玩"
                  srcDoc={injectGameCSS(htmlCode)}
                  className="w-full h-full rounded-xl"
                  sandbox="allow-scripts"
                  scrolling="no"
                  style={{ border: "none", display: "block" }}
                />
              ) : (
                <div className="game-empty h-full rounded-lg">
                  <button type="button" className="btn-primary" onClick={() => { setGameStarted(true); trackEvent("game_start", currentConvId || undefined); }}><Play size={17} aria-hidden="true" />开始试玩</button>
                </div>
              )) : (
                <div className="game-empty h-full rounded-lg">
                  <div><Gamepad2 size={38} aria-hidden="true" /><p>生成游戏后在这里预览</p></div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
