"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginErrors, loginMessage } from "@/lib/login";

const fieldClass =
  "h-12 rounded-lg border-slate-600 pl-11 text-base hover:border-slate-400 focus:border-cyan-300 focus:ring-cyan-300/25 motion-reduce:transition-none";
const labelClass = "mb-2 text-sm normal-case tracking-normal text-slate-200";
const iconClass =
  "pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400";

export function LoginForm({ next, initialMessage }: { next: string; initialMessage?: string }) {
  const [message, setMessage] = useState(initialMessage);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setPending(true);
    setMessage(undefined);
    setVisible(false);

    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout?.(15_000),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.location) {
        window.location.replace(result.location);
        return;
      }

      const seconds = Number(response.headers.get("Retry-After"));
      if (response.status === 429 && seconds > 0) {
        const minutes = Math.ceil(seconds / 60);
        const delay = minutes === 1 ? "un minuto" : `${minutes} minuti`;
        setMessage(`Troppi tentativi. Riprova tra ${delay}.`);
      } else {
        setMessage(loginMessage(result?.error) ?? loginErrors.unavailable);
      }
    } catch {
      setMessage(loginErrors.network);
    }
    setPending(false);
  }

  return (
    <form
      action="/api/auth/login"
      method="post"
      onSubmit={submit}
      aria-busy={pending}
      aria-describedby={message ? "login-message" : undefined}
      className="space-y-5"
    >
      <input type="hidden" name="next" value={next} />
      <div>
        <Label className={labelClass} htmlFor="username">
          Nome utente
        </Label>
        <div className="relative">
          <UserRound aria-hidden className={iconClass} />
          <Input
            className={fieldClass}
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            readOnly={pending}
            required
          />
        </div>
      </div>
      <div>
        <Label className={labelClass} htmlFor="password">
          Password
        </Label>
        <div className="relative">
          <LockKeyhole aria-hidden className={iconClass} />
          <Input
            className={`${fieldClass} pr-12`}
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            readOnly={pending}
            required
          />
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0.5 top-0.5 size-11 active:bg-white/15 [@media(scripting:none)]:hidden"
            aria-label={visible ? "Nascondi password" : "Mostra password"}
            aria-controls="password"
            disabled={pending}
            onClick={() => setVisible(!visible)}
          >
            <VisibilityIcon className="size-5" aria-hidden />
          </Button>
        </div>
      </div>
      {message && (
        <p
          id="login-message"
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {message}
        </p>
      )}
      <Button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-lg active:bg-cyan-400 disabled:opacity-80 motion-reduce:transition-none"
      >
        {pending ? (
          <>
            <LoaderCircle aria-hidden className="size-5 motion-safe:animate-spin" />
            Accesso in corso…
          </>
        ) : (
          <>
            Accedi
            <ArrowRight aria-hidden className="size-5" />
          </>
        )}
      </Button>
    </form>
  );
}
