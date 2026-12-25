import { redirect } from "next/navigation";

/** The middleware sends signed-out visitors on to /login. */
export default function HomePage() {
  redirect("/dashboard/chat");
}
