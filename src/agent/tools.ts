import { Tool } from "@aws-sdk/client-bedrock-runtime";
import { GP_LIST } from "../data/gps";
import { generateAvailability } from "../data/availability";
import { ragIndex } from "../rag/index";

export const CLINIC_TOOLS: Tool[] = [
  {
    toolSpec: {
      name: "list_gps",
      description: "List all GPs at the clinic with their specialities.",
      inputSchema: {
        json: {
          type: "object",
          properties: {},
          required: [],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "get_gp_availability",
      description: "Get the available appointment slots for a specific GP today.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            gp_id: {
              type: "string",
              description: "The ID of the GP, e.g. gp-001",
            },
          },
          required: ["gp_id"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "search_medical_manual",
      description:
        "Search the clinic's chronic conditions manual for information about a medical condition. Use this when a patient describes symptoms or conditions to identify which GP speciality is most appropriate.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description:
                "The condition or symptoms to look up, e.g. 'diabetes management' or 'asthma'",
            },
          },
          required: ["query"],
        },
      },
    },
  },
];

export async function dispatchTool(
  toolName: string,
  toolInput: Record<string, unknown>
): Promise<string> {
  if (toolName === "list_gps") {
    return JSON.stringify(GP_LIST);
  }
  if (toolName === "get_gp_availability") {
    const gpId = typeof toolInput.gp_id === "string" ? toolInput.gp_id : null;
    if (!gpId) return JSON.stringify({ error: "Missing or invalid gp_id" });
    const gp = GP_LIST.find((g) => g.id === gpId);
    if (!gp) return JSON.stringify({ error: `GP not found: ${gpId}` });
    const result = generateAvailability(gpId);
    return JSON.stringify(result);
  }
  if (toolName === "search_medical_manual") {
    const query = typeof toolInput.query === "string" ? toolInput.query : "";
    if (!query) return JSON.stringify({ error: "Missing or invalid query" });
    return await ragIndex.searchManual(query);
  }
  return JSON.stringify({ error: "Unknown tool: " + toolName });
}
