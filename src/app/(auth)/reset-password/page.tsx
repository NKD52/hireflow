import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password - HireFlow",
  description: "Choose a new password for your HireFlow account.",
};

export default function ResetPasswordPage() {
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
          <h1 className="mt-2 text-base font-semibold tracking-tight text-foreground">
            Set a new password
          </h1>
          <p className="text-xs text-muted-foreground">
            Enter a new password with at least 8 characters for your account.
          </p>
        </div>

        <ResetPasswordForm />
      </div>
    </main>
  );
}
