import { serve } from "@hono/node-server";
import type { Bindings } from "./env";
import app from "./index";

const port = Number.parseInt(process.env.PORT ?? "8787", 10) || 8787;
const envBindings = process.env as unknown as Bindings;

serve(
  {
    fetch: (request) => app.fetch(request, envBindings),
    port,
    hostname: "0.0.0.0",
  },
  (info) => {
    console.log(`Imperiial API listening on http://0.0.0.0:${info.port}`);
  },
);
