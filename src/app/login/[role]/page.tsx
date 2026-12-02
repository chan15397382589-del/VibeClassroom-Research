import { notFound } from "next/navigation";
import RoleLogin from "@/components/RoleLogin";

export default async function RolePage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== "guest" && role !== "student" && role !== "teacher") notFound();
  return <RoleLogin key={role} role={role} />;
}
