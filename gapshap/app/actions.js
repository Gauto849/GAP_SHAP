// app/actions.js
'use server'

import { signIn , signOut } from "../auth";

export async function handleGoogleSignIn() {
  await signIn("google", { redirectTo: "/chat" });
}

export async function handleGitHubSignIn() {
  await signIn("github", { redirectTo: "/chat" });
}

export async function handleSignOut() {
  await signOut({ redirectTo: "/" });
}
