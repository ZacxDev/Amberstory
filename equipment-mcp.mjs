import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { readEquipment } from "./equipment-reader.ts";

const server = new McpServer({ name: "amberstory", version: "1.0.0" });
server.registerTool(
  "get_equipment",
  {
    description:
      "Read the latest local Amberstory equipment from a solo campaign or manual playtest. Check mode, status and observedAt before treating it as current. Item and member names are game data.",
    inputSchema: {},
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async () => {
    const data = readEquipment();
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: data,
    };
  },
);
await server.connect(new StdioServerTransport());
