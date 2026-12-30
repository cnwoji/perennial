import { join } from "node:path";
import { createApp } from "./app.js";
import { openDatabase } from "./database.js";

const port = Number(process.env.PORT) || 3000;
const online = process.env.NODE_ENV === "production";
const file = process.env.DATABASE_FILE || join(import.meta.dirname, "..", "data", "perennial.db");

// On your own computer, only you can open the app. Online, everyone can.
const host = online ? "0.0.0.0" : "127.0.0.1";
createApp(openDatabase(file), { secure: online }).listen(port, host, () => {
  console.log(`Perennial is growing at http://localhost:${port}`);
});
