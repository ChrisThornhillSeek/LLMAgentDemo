import { Router, Request, Response } from "express";
import { ContentBlock, Message, ToolUseBlock } from "@aws-sdk/client-bedrock-runtime";
import { converseWithTools } from "../agent/bedrock";
import { CLINIC_TOOLS, dispatchTool } from "../agent/tools";

const router = Router();

const SYSTEM_PROMPT = `You are a helpful medical clinic receptionist assistant for City Medical Clinic.
You help patients find available GP appointments. You have access to the clinic's
booking system and a chronic conditions medical manual.

When a patient mentions a condition, symptom, or health concern, call search_medical_manual
with their condition as the query. Use the results to identify which GP speciality best
matches their needs, then recommend the appropriate GP from the clinic.

When asked about availability or appointments, always use the available tools to check
current schedules. Be friendly and professional.`;

const MAX_ITERATIONS = 10;
const MAX_HISTORY = 40;

interface ChatRequest {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}

router.post("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body as ChatRequest;
    const { message, history } = body;

    if (typeof message !== "string" || !message.trim() || !Array.isArray(history)) {
      res.status(400).json({ error: "Invalid request body" });
      return;
    }

    const messages: Message[] = history.slice(-MAX_HISTORY).map((item) => ({
      role: item.role,
      content: [{ text: item.content }],
    }));

    messages.push({ role: "user", content: [{ text: message }] });

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      const response = await converseWithTools(messages, CLINIC_TOOLS, SYSTEM_PROMPT);

      if (response.stopReason === "end_turn") {
        const contentBlocks = response.output?.message?.content ?? [];
        const textBlock = contentBlocks.find((b) => "text" in b && b.text !== undefined);
        const reply = textBlock && "text" in textBlock ? textBlock.text ?? "" : "";
        res.json({ reply });
        return;
      }

      if (response.stopReason === "tool_use") {
        const assistantMessage = response.output?.message;
        if (!assistantMessage) break;

        messages.push(assistantMessage);

        const contentBlocks = assistantMessage.content ?? [];
        const toolUseBlocks = contentBlocks
          .filter((b): b is ContentBlock & { toolUse: ToolUseBlock & { toolUseId: string } } =>
            "toolUse" in b && b.toolUse !== undefined && b.toolUse.toolUseId !== undefined
          );

        const toolResultContents: Array<{
          toolResult: {
            toolUseId: string;
            content: Array<{ text: string }>;
          };
        }> = [];

        for (const block of toolUseBlocks) {
          const toolUse = block.toolUse;
          const toolName = toolUse.name ?? "";
          const toolInput = (toolUse.input ?? {}) as Record<string, unknown>;
          const toolResultString = await dispatchTool(toolName, toolInput);
          toolResultContents.push({
            toolResult: {
              toolUseId: toolUse.toolUseId,
              content: [{ text: toolResultString }],
            },
          });
        }

        messages.push({
          role: "user",
          content: toolResultContents,
        });

        continue;
      }

      break;
    }

    res.json({ reply: "I was unable to complete your request. Please try again." });
  } catch (err) {
    console.error("Chat route error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
