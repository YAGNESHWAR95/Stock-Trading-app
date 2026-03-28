import "./src/config/loadEnv.js";
import { bootstrap } from "./src/bootstrap.js";

bootstrap().catch((err) => {
  console.error("Failed to start:", err.message);
  process.exit(1);
});
