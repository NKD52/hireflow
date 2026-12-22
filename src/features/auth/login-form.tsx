"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  forgotPasswordSchema,
  loginSchema,
  type ForgotPasswordInput,
  type LoginInput,
} from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormMode = "login" | "forgot";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = React.useState<FormMode>("login");
  const [showPassword, setShowPassword] = React.useState(false);
  const [demoLoading, setDemoLoading] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = React.useState<string | null>(
    null,
  );

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const forgotForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const isBusy =
    demoLoading ||
    loginForm.formState.isSubmitting ||
    forgotForm.formState.isSubmitting;

  async function handleLaunchDemo() {
    setFormError(null);
    setDemoLoading(true);

    const supabase = createClient();
    let signedIn = false;

    try {
      const { error: anonError } = await supabase.auth.signInAnonymously();

      if (anonError) {
        setFormError(
          anonError.message ||
            "Unable to start an anonymous demo session. Please try again.",
        );
        return;
      }

      signedIn = true;

      const response = await fetch("/api/demo/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        await supabase.auth.signOut().catch(() => {});
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setFormError(
          payload?.error?.message ??
            "Unable to provision demo workspace. Please try again.",
        );
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      if (signedIn) {
        await supabase.auth.signOut().catch(() => {});
      }
      setFormError(
        "A network error occurred while launching the demo workspace.",
      );
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleLoginSubmit(values: LoginInput) {
    setFormError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setFormError(error.message || "Invalid email or password.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setFormError("Unable to sign in right now. Please try again.");
    }
  }

  async function handleForgotSubmit(values: ForgotPasswordInput) {
    setFormError(null);
    setResetSentEmail(null);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        values.email,
        { redirectTo },
      );

      if (error) {
        setFormError(
          error.message || "Unable to send password reset instructions.",
        );
        return;
      }

      setResetSentEmail(values.email);
    } catch {
      setFormError("Unable to send reset instructions right now.");
    }
  }

  function switchMode(nextMode: FormMode) {
    setMode(nextMode);
    setFormError(null);
    setResetSentEmail(null);
  }

  if (mode === "forgot") {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-base font-semibold tracking-tight text-foreground">
            Reset password
          </h1>
          <p className="text-xs text-muted-foreground">
            Enter your work email and we will send a link to choose a new
            password.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-error/40 bg-error/5 px-3 py-2.5 text-xs text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {resetSentEmail && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-[6px] border border-success/40 bg-success/5 px-3 py-2.5 text-xs text-success"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Password reset instructions have been sent to{" "}
              <span className="font-medium">{resetSentEmail}</span>.
            </span>
          </div>
        )}

        <form
          onSubmit={forgotForm.handleSubmit(handleForgotSubmit)}
          className="space-y-3.5"
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">Work email</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="name@northstar.io"
              disabled={isBusy}
              aria-invalid={Boolean(forgotForm.formState.errors.email)}
              aria-describedby={
                forgotForm.formState.errors.email
                  ? "forgot-email-error"
                  : undefined
              }
              {...forgotForm.register("email")}
            />
            {forgotForm.formState.errors.email && (
              <p
                id="forgot-email-error"
                className="text-xs text-error"
                role="alert"
              >
                {forgotForm.formState.errors.email.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isBusy}>
            {forgotForm.formState.isSubmitting && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            Send reset link
          </Button>
        </form>

        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Button
          type="button"
          size="lg"
          className="w-full font-medium"
          disabled={isBusy}
          onClick={handleLaunchDemo}
        >
          {demoLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {demoLoading ? "Preparing workspace..." : "Explore Live Demo"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Instant access to a seeded 120-employee Northstar Industries
          workspace.
        </p>
      </div>

      <div className="relative flex items-center">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs text-muted-foreground">
          or sign in with email
        </span>
        <div className="flex-1 border-t border-border" />
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[6px] border border-error/40 bg-error/5 px-3 py-2.5 text-xs text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form
        onSubmit={loginForm.handleSubmit(handleLoginSubmit)}
        className="space-y-3.5"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor="login-email">Work email</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@northstar.io"
            disabled={isBusy}
            aria-invalid={Boolean(loginForm.formState.errors.email)}
            aria-describedby={
              loginForm.formState.errors.email ? "login-email-error" : undefined
            }
            {...loginForm.register("email")}
          />
          {loginForm.formState.errors.email && (
            <p
              id="login-email-error"
              className="text-xs text-error"
              role="alert"
            >
              {loginForm.formState.errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <button
              type="button"
              onClick={() => switchMode("forgot")}
              className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={isBusy}
              className="pr-9"
              aria-invalid={Boolean(loginForm.formState.errors.password)}
              aria-describedby={
                loginForm.formState.errors.password
                  ? "login-password-error"
                  : undefined
              }
              {...loginForm.register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              disabled={isBusy}
              className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {loginForm.formState.errors.password && (
            <p
              id="login-password-error"
              className="text-xs text-error"
              role="alert"
            >
              {loginForm.formState.errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="outline"
          className="w-full"
          disabled={isBusy}
        >
          {loginForm.formState.isSubmitting && (
            <Loader2 className="h-4 w-4 animate-spin" />
          )}
          Sign in
        </Button>
      </form>
    </div>
  );
}
