"use server";

import { redirect, RedirectType } from "next/navigation";
import { destroySession } from "@/lib/auth";

export async function logoutAction() {
  await destroySession();
  redirect("/login", RedirectType.replace);
}
