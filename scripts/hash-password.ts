/**
 * Generate ADMIN_PASSWORD_HASH for the admin dashboard (docs/ADR/0003).
 *
 *     npm run admin:hash-password
 *
 * Prompts for the password twice without showing it (nothing goes to your
 * shell history), then prints the scrypt hash to put in .env.local or the
 * Vercel environment. The password itself is never stored anywhere.
 *
 * Runs with plain Node (24+ strips TypeScript types natively).
 */

import { stdin, stdout } from "node:process";

import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/server/password.ts";

/** Read one line from the terminal without echoing it. */
function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error("Run this in an interactive terminal."));
      return;
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          // Ctrl+C
          stdin.setRawMode(false);
          stdout.write("\n");
          process.exit(130);
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
        } else {
          value += char;
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  const password = await promptHidden(
    `Admin password (at least ${MIN_PASSWORD_LENGTH} characters): `,
  );
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(
      `Too short: use at least ${MIN_PASSWORD_LENGTH} characters (a password manager can generate one).`,
    );
    process.exit(1);
  }
  const confirmation = await promptHidden("Repeat the password: ");
  if (confirmation !== password) {
    console.error("The passwords don't match. Nothing was generated.");
    process.exit(1);
  }
  const hash = await hashPassword(password);
  console.log("\nAdd this line to .env.local (or the Vercel environment):\n");
  console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
