const destinations = new Set([
  "/dashboard",
  "/expenses",
  "/loans",
  "/incomes",
  "/investments",
  "/one-time-payments",
  "/settings",
]);

export function loginDestination(value: unknown) {
  const fallback = "/dashboard";
  if (typeof value !== "string" || !destinations.has(value.split(/[?#]/, 1)[0])) {
    return fallback;
  }

  const url = new URL(value, "https://app.invalid");
  url.searchParams.delete("_rsc");
  return url.pathname + url.search + url.hash;
}

export const loginErrors = {
  invalid: "Nome utente o password errati. Controlla i dati e riprova.",
  limited: "Troppi tentativi. Attendi qualche minuto prima di riprovare.",
  unavailable: "Accesso non disponibile. Riprova tra poco.",
  cookies: "Sessione non salvata. Abilita i cookie e verifica di usare HTTPS.",
  expired: "La sessione è scaduta. Accedi di nuovo per continuare.",
  network: "Connessione interrotta. Verifica la rete e riprova.",
};

export function loginMessage(error: unknown) {
  if (typeof error === "string" && Object.hasOwn(loginErrors, error)) {
    return loginErrors[error as keyof typeof loginErrors];
  }
}
