import { startServer } from "./server.js";

const port = Number(process.env.PORT) || 3000;

startServer(port)
  .then(() => {
    console.log(`Taste Catalogs listening on 0.0.0.0:${port}`);
  })
  .catch((error) => {
    console.error("Failed to start Taste Catalogs", error);
    process.exit(1);
  });
