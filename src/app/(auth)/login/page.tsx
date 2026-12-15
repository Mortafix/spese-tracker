import Image from "next/image";
import { Card, CardDescription } from "@/components/ui/card";
import { getConfiguredUsername } from "@/lib/config";
import { loginDestination, loginErrors, loginMessage } from "@/lib/login";
import { LoginForm } from "./login-form";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next, error, check } = await searchParams;
  const localDemo = process.env.NODE_ENV === "development" && !process.env.APP_PASSWORD_HASH;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(8,145,178,0.2),transparent_65%)] px-4 py-8">
      <Card className="w-full max-w-[420px] rounded-2xl bg-slate-900/90 p-6 sm:p-9">
        <header className="mb-7 text-center">
          <Image
            src="/brand/favicons/web-app-manifest-192x192.png"
            alt=""
            width={60}
            height={60}
            unoptimized
            className="mx-auto mb-4"
          />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Spese Tracker
          </h1>
          <CardDescription>Accedi con l’account condiviso.</CardDescription>
        </header>
        <LoginForm
          next={loginDestination(next)}
          initialMessage={check === "1" ? loginErrors.cookies : loginMessage(error)}
        />
        {localDemo && (
          <p className="mt-5 text-center text-sm text-slate-400">
            In locale usa <strong>{getConfiguredUsername()}</strong> e la password <strong>password</strong>.
          </p>
        )}
      </Card>
    </main>
  );
}
