import { ChartNoAxesColumnIncreasing, Gamepad2, MessageSquareText, ShieldCheck, Star, UsersRound } from "lucide-react";

export const ADMIN_SECTIONS = [
  { id: "students", label: "学生管理", Icon: UsersRound },
  { id: "messages", label: "对话记录", Icon: MessageSquareText },
  { id: "projects", label: "作品审核", Icon: ShieldCheck },
  { id: "data_overview", label: "数据总览", Icon: ChartNoAxesColumnIncreasing },
  { id: "game_maker", label: "游戏制作", Icon: Gamepad2 },
  { id: "cat", label: "作品创造力评价", Icon: Star },
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number]["id"];

export function AdminNavigation({ active, onChange }: {
  active: AdminSection;
  onChange?: (section: Exclude<AdminSection, "cat">) => void;
}) {
  return (
    <nav className="teacher-nav" aria-label="教师后台模块">
      {ADMIN_SECTIONS.map(({ id, label, Icon }) => {
        const current = active === id ? "page" : undefined;
        const content = <><Icon size={18} aria-hidden="true" /><span>{label}</span></>;
        if (id === "cat" || !onChange) {
          const href = id === "cat" ? "/admin/cat" : `/admin?section=${id}`;
          return <a key={id} href={href} aria-current={current}>{content}</a>;
        }
        return <button key={id} type="button" onClick={() => onChange(id)} aria-current={current}>{content}</button>;
      })}
    </nav>
  );
}
