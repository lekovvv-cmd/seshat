import { createApp } from "./app";

const port = Number.parseInt(process.env.PORT ?? "8080", 10);
const app = createApp();

app.listen(port, () => {
  console.log(`Seshat backend listening on http://localhost:${port}`);
});
