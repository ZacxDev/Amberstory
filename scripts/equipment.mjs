// Use the same MCP tool even from a shell without a registered MCP client.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
const client = new Client({ name: "amberstory-equipment", version: "1.0.0" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      args: ["--import", "tsx", "equipment-mcp.mjs"],
    }),
  );
  const result = await client.callTool({
    name:
      process.argv[2] === "game"
        ? "get_game_state"
        : process.argv[2] === "history"
          ? "get_rival_history"
          : "get_equipment",
    arguments: {},
  });
  console.log(result.content[0].text);
  if (result.isError) process.exitCode = 1;
} finally {
  await client.close();
}
