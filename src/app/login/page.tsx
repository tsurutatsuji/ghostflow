"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(false);

    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setError(true);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <h1 className="text-cyber text-[1.2rem] mb-6">GhostFlow</h1>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          autoFocus
          className="w-full bg-surface border border-border px-4 py-3 text-text placeholder:text-text-dim focus:outline-none focus:border-cyber transition-colors mb-4"
        />
        {error && (
          <p className="text-error text-[0.85rem] mb-4">
            パスワードが正しくありません
          </p>
        )}
        <button
          type="submit"
          className="w-full px-6 py-3 bg-cyber text-bg font-bold hover:bg-text transition-colors text-[0.9rem]"
        >
          Login
        </button>
      </form>
    </div>
  );
}
