import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonClass } from "@/components/ui";

export default function NoAccess() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <ShieldAlert className="h-10 w-10 text-zinc-300" />
      <h1 className="mt-4 text-lg font-semibold text-zinc-900">You don&apos;t have access to this page</h1>
      <p className="mt-1 max-w-sm text-sm text-zinc-500">Your role doesn&apos;t include this area. If you need it, ask a founder or admin to change your role.</p>
      <Link href="/dashboard" className={buttonClass("outline", "md", "mt-6")}>
        Back to dashboard
      </Link>
    </div>
  );
}
