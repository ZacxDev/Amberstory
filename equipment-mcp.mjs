import { readGame } from "./game-reader.ts";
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
for (const [name, description] of [
  [
    "get_game_state",
    "Latest local solo campaign or F8 observation. Includes clock, player position, stamina, combat and effort counters, material handoffs, rival stock and goals, decisions, tool durability, recent movement and Whisperwood tree reserve. Check status, observedAt and tick. No raw saves or room data.",
  ],
  [
    "get_rival_history",
    "Up to 12 recorded local game observations, oldest first in the most recent browser session. Recent events may overlap between samples. Check timestamps before diagnosing travel, harvesting, combat or shortages.",
  ],
]) {
  server.registerTool(
    name,
    {
      description,
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const data = readGame(name === "get_rival_history");
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        structuredContent: data,
      };
    },
  );
}
await server.connect(new StdioServerTransport());
