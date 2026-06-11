import express from "express";
import cors from "cors";
import path from "node:path";
import clinicRouter from "./routes/clinic";
import chatRouter from "./routes/chat";
import { ragIndex } from "./rag/index";

const app = express();

app.use(cors());
app.use(express.json({ limit: "32kb" }));

app.use("/api", clinicRouter);
app.use("/api/chat", chatRouter);

app.use(express.static(path.join(__dirname, "../public")));

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, async () => {
  console.log(`Server running on http://localhost:${PORT}`);
  await ragIndex.initialise();
});
