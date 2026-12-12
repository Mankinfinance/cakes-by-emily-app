"use client";

import { useState } from "react";
import { postJson } from "@/components/client/post";

/** "Register your interest" for a class with no dates yet. */
export function InterestForm({ classTypeId, className }: { classTypeId: string; className: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [preferred, setPreferred] = useState("");
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "new" | "listed">("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await postJson<{ alreadyListed: boolean }>("/api/classes/interest", { classTypeId, name, email, preferred, seats });
      setDone(r.alreadyListed ? "listed" : "new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card p-6" role="status" data-testid="interest-done">
        <p className="font-serif text-2xl">You&apos;re on the list</p>
        <p className="mt-2 text-muted">
          {done === "listed"
            ? `You're already on the list for ${className}. We'll email you as soon as a date opens.`
            : `Thanks ${name.split(" ")[0]}! As soon as Emily adds a date for ${className}, you'll get an email with a link to book.`}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card grid gap-4 p-6" data-testid="interest-form">
      <div>
        <h2 className="font-serif text-2xl">Register your interest</h2>
        <p className="mt-1 text-sm text-muted">No dates yet. Leave your details and you&apos;ll be first to hear when one opens.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Your name</span>
          <input className="field" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="label">Email</span>
          <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <label>
          <span className="label">Preferred days and times</span>
          <input
            className="field"
            maxLength={300}
            placeholder="For example, Saturday afternoons or Friday nights"
            value={preferred}
            onChange={(e) => setPreferred(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Seats</span>
          <select className="field" value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="rounded-xl bg-blush px-4 py-3 text-sm" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary justify-self-start" disabled={busy} data-testid="interest-submit">
        {busy ? "Sending..." : "Let me know when there's a date"}
      </button>
    </form>
  );
}
