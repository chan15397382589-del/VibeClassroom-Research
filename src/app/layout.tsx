import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./viewport.css";
import SupabaseProvider from "@/components/SupabaseProvider";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  title: "AI 游戏创作课堂",
  description: "小学生 AI 游戏创作与管理系统",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased">
        <SupabaseProvider>{children}</SupabaseProvider>
      </body>
    </html>
  );
}
