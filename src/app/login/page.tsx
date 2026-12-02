import Link from "next/link";
import { ArrowRight, Compass, GraduationCap, Presentation } from "lucide-react";

export default function ChooseRole() {
  return <>
    <h1 className="login-title">选择你的身份</h1>
    <nav className="role-choices" aria-label="选择课堂入口">
      {([
        ["guest", "访客", Compass], ["student", "学生", GraduationCap], ["teacher", "教师", Presentation],
      ] as const).map(([path, label, Icon]) => <Link className="role-choice" key={path} href={"/login/" + path}>
        <Icon size={23} aria-hidden="true" /><span>{label}</span><ArrowRight size={18} aria-hidden="true" />
      </Link>)}
    </nav>
  </>;
}
