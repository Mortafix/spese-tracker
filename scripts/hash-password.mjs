import bcrypt from "bcryptjs";

const password = process.argv[2];

if (!password) {
  console.error('Usage: npm run hash-password -- "your-password"');
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
// Avoid variable expansion of bcrypt's dollar signs in .env files and shells.
console.log(`APP_PASSWORD_HASH=base64:${Buffer.from(hash).toString("base64")}`);
