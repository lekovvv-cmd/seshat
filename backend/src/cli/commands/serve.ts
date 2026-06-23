import { createApp } from "../../app";

export function serve(port = Number.parseInt(process.env.PORT ?? "8080", 10)): void {
  const app = createApp();
  app.listen(port, () => {
    console.log(`Seshat backend listening on http://localhost:${port}`);
  });
}
