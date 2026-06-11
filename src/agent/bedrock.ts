import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseCommandOutput,
  Message,
  Tool,
} from "@aws-sdk/client-bedrock-runtime";

const REGION = process.env.AWS_REGION ?? "ap-southeast-2";
const MODEL_ID = process.env.BEDROCK_MODEL_ID ?? "au.anthropic.claude-haiku-4-5-20251001-v1:0";

const client = new BedrockRuntimeClient({ region: REGION });

export async function converseWithTools(
  messages: Message[],
  tools: Tool[],
  systemPrompt: string
): Promise<ConverseCommandOutput> {
  const command = new ConverseCommand({
    modelId: MODEL_ID,
    messages,
    system: [{ text: systemPrompt }],
    toolConfig: { tools },
  });
  return client.send(command);
}
