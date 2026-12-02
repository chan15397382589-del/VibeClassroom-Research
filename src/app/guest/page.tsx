import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GUEST_COOKIE, guestIdentity } from "@/lib/guest-access";
import GuestWorkspace from "./GuestWorkspace";

export default async function GuestPage() {
  const id = guestIdentity((await cookies()).get(GUEST_COOKIE)?.value);
  if (!id) redirect("/login/guest");
  return <GuestWorkspace key={id} guestId={id} />;
}
