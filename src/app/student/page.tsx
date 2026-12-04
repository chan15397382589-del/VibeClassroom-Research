"use client";

import { useState, useEffect, type ComponentType } from "react";
import { supabase } from "@/components/SupabaseProvider";
import { fetchUserProfile } from "@/lib/classroom-profile";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ClipboardList, Gamepad2, Images, Lightbulb, LogOut, MessagesSquare, NotebookPen, UserRound } from "lucide-react";

const loaders = {
  ideation: () => import("@/components/ModuleIdeation"),
  create: () => import("@/components/ModuleCreate"),
  showcase: () => import("@/components/ModuleShowcase"),
  gallery: () => import("@/components/ModuleGallery"),
  reflection: () => import("@/components/ModuleReflection"),
};
type ModuleId = keyof typeof loaders;
const MODULES: { id: ModuleId; label: string; shortLabel: string; Icon: typeof Gamepad2 }[] = [
  { id: "ideation", label: "游戏构思", shortLabel: "构思", Icon: Lightbulb },
  { id: "create", label: "游戏设计", shortLabel: "设计", Icon: Gamepad2 },
  { id: "showcase", label: "同伴互评", shortLabel: "互评", Icon: MessagesSquare },
  { id: "gallery", label: "班级作品", shortLabel: "作品", Icon: Images },
  { id: "reflection", label: "我的反思", shortLabel: "反思", Icon: NotebookPen },
];

function ModuleLoader() {
  return (
    <div role="status" className="flex items-center justify-center h-40">
      <div className="text-center">
        <div className="w-6 h-6 border-2 border-zinc-200 border-t-zinc-700 rounded-full animate-spin mx-auto mb-3"></div>
        <p className="text-zinc-500 text-sm">正在加载课堂</p>
      </div>
    </div>
  );
}

export default function StudentPage() {
  const router = useRouter();
  const [student, setStudent] = useState<{ id: string; name: string } | null>(null);
  const [selected, setActiveModule] = useState<ModuleId | null>(null);
  const activeModule = selected ?? "ideation";
  const [panel, setPanel] = useState<{ id: ModuleId; Component: ComponentType<{ userId: string }> } | null>(null);
  const [failedPanel, setFailedPanel] = useState<ModuleId | null>(null);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get("module") || localStorage.getItem("gotoModule");
    setActiveModule(MODULES.find(({ id }) => id === target)?.id ?? "ideation");
  }, []);

  // 模块代码与身份校验并行。只有两者都完成时才挂载学生界面。
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setFailedPanel(null);
    loaders[selected]().then(({ default: Component }) => {
      if (active) setPanel({ id: selected, Component });
    }).catch(() => {
      if (active) setFailedPanel(selected);
    });
    return () => { active = false; };
  }, [selected, attempt]);

  useEffect(() => {
    let active = true;
    let currentToken: string | undefined;
    let verifiedId: string | undefined;
    setProblem("");
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        currentToken = undefined;
        verifiedId = undefined;
        setStudent(null);
        router.replace("/login");
        return;
      }
      const token = session.access_token;
      if (currentToken === token) return;
      currentToken = token;
      if (verifiedId !== session.user.id) {
        verifiedId = undefined;
        setStudent(null);
      }
      setProblem("");
      void fetchUserProfile(session).then((profile) => {
        if (!active || currentToken !== token) return;
        if (profile.role === "admin") {
          setStudent(null);
          router.replace("/admin");
          return;
        }
        verifiedId = profile.id;
        localStorage.removeItem("gotoModule");
        setStudent({ id: profile.id, name: profile.name });
      }).catch((error) => {
        if (!active || currentToken !== token) return;
        if (error?.status === 401 || error?.status === 403) {
          setStudent(null);
          router.replace("/login?action=switch");
        } else if (!verifiedId) {
          setProblem("暂时无法连接课堂，请检查网络后重试。");
        }
      });
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [attempt, router]);

  const Panel = panel?.id === selected ? panel?.Component : undefined;
  const message = problem || (failedPanel === activeModule ? "课堂模块下载失败，请重试。" : "");

  return (
    <div className="vibe-surface min-h-screen">
      <header className="codex-topbar">
        <div className="student-topbar">
          <div className="vibe-brand">
            <span className="codex-brand-mark"><Gamepad2 size={21} aria-hidden="true" /></span>
            <span>AI 游戏创作课堂</span>
          </div>
          <nav className="student-nav classroom-tabs" aria-label="学习模块">
            {MODULES.map(({ id, label, shortLabel, Icon }) => (
              <button
                type="button"
                key={id}
                aria-label={label}
                onClick={() => setActiveModule(id)}
                aria-current={activeModule === id ? "page" : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="module-label">{label}</span><span className="module-label-short">{shortLabel}</span>
                {activeModule === id ? <Check className="choice-cue" aria-hidden="true" /> : <ArrowRight className="choice-cue" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div className="student-tools">
            <Link href="/student/tasks" className="btn-secondary"><ClipboardList size={16} aria-hidden="true" />课堂任务</Link>
            {student?.name && <span className="student-name"><UserRound size={16} aria-hidden="true" />{student.name}</span>}
            <button
              onClick={async () => { await supabase.auth.signOut(); router.push("/login?action=switch"); }}
              className="btn-secondary"
            >
              <LogOut size={16} aria-hidden="true" />退出
            </button>
          </div>
        </div>
      </header>
      <main className={`codex-page student-workspace${activeModule === "ideation" || activeModule === "create" ? " workshop-sheet" : ""}`} data-module={activeModule}>
        <h1 className="vibe-page-title">{MODULES.find(({ id }) => id === activeModule)?.label}</h1>
        {message ? (
          <div className="flex h-40 flex-col items-center justify-center gap-3">
            <p role="alert" className="text-sm">{message}</p>
            <button type="button" className="btn-secondary" onClick={() => setAttempt((n) => n + 1)}>重试</button>
          </div>
        ) : student && Panel ? <Panel key={student.id} userId={student.id} /> : <ModuleLoader />}
      </main>
    </div>
  );
}
