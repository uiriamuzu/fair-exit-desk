import { createApi } from "./api";
const app = createApi();
console.log(
  await app.listen({
    port: Number(process.env.PORT ?? 8787),
    host: "127.0.0.1",
  }),
);
