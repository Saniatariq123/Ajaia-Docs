
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FileText, Mail, Lock } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setError("");
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      if (isLogin) {
        // EXISTING USER LOGIN
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

        if (error) {
          if (error.message.toLowerCase().includes("email not confirmed")) {
            throw new Error(
              "Please confirm your email before signing in. Check your inbox."
            );
          }

          if (
            error.message.toLowerCase().includes("invalid login credentials")
          ) {
            throw new Error(
              "Incorrect email or password. If you have not registered yet, please create an account."
            );
          }

          throw error;
        }

        if (!data.session) {
          throw new Error("Login failed. Please try again.");
        }

        router.replace("/");
        router.refresh();

      } else {
        // NEW USER REGISTRATION
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (error) {
          const msg = error.message.toLowerCase();

          if (
            msg.includes("already registered") ||
            msg.includes("already exists") ||
            msg.includes("user already")
          ) {
            throw new Error(
              "This email may already have an account. Please select Sign in instead."
            );
          }

          if (
            msg.includes("rate limit") ||
            msg.includes("email rate limit")
          ) {
            throw new Error(
              "Too many confirmation emails have been requested. Please wait before trying again."
            );
          }

          throw error;
        }

        // If email confirmation is disabled, Supabase may
        // immediately create a session.
        if (data.session) {
          router.replace("/");
          router.refresh();
          return;
        }

        // Account registered; ask the user to confirm once.
        setIsLogin(true);

        setMessage(
          "Your account has been created! Please confirm your email using the link we sent you. After confirmation, return here and sign in with the same email and password. You will not need to register again."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-5">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <FileText size={28} />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            Ajaia Docs
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            {isLogin
              ? "Welcome back! Sign in to your workspace."
              : "Create your account to start collaborating."}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setIsLogin(true);
              setError("");
              setMessage("");
            }}
            className={`rounded-lg py-2 text-sm font-semibold ${
              isLogin
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-500"
            }`}
          >
            Sign in
          </button>

          <button
            type="button"
            onClick={() => {
              setIsLogin(false);
              setError("");
              setMessage("");
            }}
            className={`rounded-lg py-2 text-sm font-semibold ${
              !isLogin
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-500"
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Email address
            </label>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 focus-within:border-indigo-500">
              <Mail size={18} className="text-slate-400" />

              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Password
            </label>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 focus-within:border-indigo-500">
              <Lock size={18} className="text-slate-400" />

              <input
                type="password"
                required
                minLength={8}
                autoComplete={
                  isLogin ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full text-sm outline-none"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-600"
            >
              {error}
            </p>
          )}

          {message && (
            <p
              role="status"
              className="rounded-lg bg-green-50 p-3 text-sm text-green-700"
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : isLogin
                ? "Sign in"
                : "Create account"}
          </button>

        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Secure document workspace powered by Supabase.
        </p>

      </div>
    </main>
  );
}
