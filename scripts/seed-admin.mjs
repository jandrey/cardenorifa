import { scryptSync, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL não configurada.");

const username = process.env.DEFAULT_ADMIN_USER || "admin";
const password = process.env.DEFAULT_ADMIN_PASSWORD || "Rifa@2026!";
const salt = randomBytes(16).toString("hex");
const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
const sql = neon(url);

await sql.query(
  `insert into admin_users (username, password_hash, display_name)
   values ($1, $2, $3)
   on conflict (username) do update set password_hash = excluded.password_hash, display_name = excluded.display_name`,
  [username.toLowerCase(), passwordHash, "Administrador"],
);

console.log(`Administrador criado: ${username}`);
