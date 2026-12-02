import { Gamepad2 } from "lucide-react";
import LoginGameCollage from "@/components/LoginGameCollage";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <main className="login-screen"><div className="login-layout">
    <section className="login-showcase" aria-label="VibeClassroom">
      <div className="login-identity"><Gamepad2 className="h-8 w-8" aria-hidden="true" /><span>VibeClassroom</span></div>
      <p className="login-slogan">和 AI 一起，<br />创造你的<br /><span>小游戏</span><b>。</b></p>
      <LoginGameCollage />
    </section>
    <section className="login-card" aria-label="课堂入口">{children}</section>
  </div></main>;
}
