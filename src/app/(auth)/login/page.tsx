import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in — HireFlow",
  description:
    "Sign in to HireFlow or launch an isolated Northstar Industries demo workspace.",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-[400px] rounded-[10px] border border-border bg-surface p-6 shadow-none sm:p-7">
        <div className="mb-6 flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-accent text-xs font-semibold text-accent-foreground"
              aria-hidden="true"
            >
              HF
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              HireFlow
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Workforce onboarding, compliance documents, and HR operations.
          </p>
        </div>

        <LoginForm />
      </div>

      <p className="mt-5 text-center text-xs text-muted-foreground">
        Demo workspaces are isolated per visitor and expire after 24 hours.
      </p>
    </main>
  );
}
