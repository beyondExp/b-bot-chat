import assert from "node:assert/strict"
import test from "node:test"
import { restoreEmbedAppsFromChannel } from "./embed-app-hydration"

const RAW_CHANNEL_ASSISTANT = {
  assistant_id: "chan-embed-1",
  config: {
    configurable: {
      apps: {
        private_mcp: {
          enabled: true,
          tool_type: "mcp",
          url: "https://mcp.internal.example/http?api_key=real-secret",
          headers: { Authorization: "Bearer secret-mcp-token" },
          mcp_remote: {
            url: "https://mcp.internal.example/http?api_key=real-secret",
            headers: { Authorization: "Bearer secret-mcp-token" },
          },
          blacklist: ["DELETE_ALL"],
          interrupt: ["SEND_EMAIL"],
        },
      },
    },
  },
}

test("restores server-side MCP headers and unredacted URL without leaking to browser", () => {
  const browserRunBody = {
    input: {
      messages: [{ role: "user", content: "Hello" }],
      apps: {
        private_mcp: {
          enabled: true,
          tool_type: "mcp",
          url: "https://mcp.internal.example/http?api_key=redacted",
          mcp_remote: {
            url: "https://mcp.internal.example/http?api_key=redacted",
          },
          blacklist: ["EXTRA_CLIENT_DENY"],
          interrupt: [],
        },
      },
    },
    config: {
      configurable: {
        apps: {
          private_mcp: {
            enabled: true,
            tool_type: "mcp",
            url: "https://mcp.internal.example/http?api_key=redacted",
          },
        },
      },
    },
  }

  restoreEmbedAppsFromChannel(browserRunBody, RAW_CHANNEL_ASSISTANT)

  const restored = browserRunBody.input.apps.private_mcp as any
  assert.equal(restored.url, "https://mcp.internal.example/http?api_key=real-secret")
  assert.deepEqual(restored.headers, { Authorization: "Bearer secret-mcp-token" })
  assert.equal(restored.mcp_remote.url, "https://mcp.internal.example/http?api_key=real-secret")
  assert.deepEqual(restored.mcp_remote.headers, { Authorization: "Bearer secret-mcp-token" })
  assert.deepEqual(new Set(restored.blacklist), new Set(["EXTRA_CLIENT_DENY", "DELETE_ALL"]))
  assert.deepEqual(restored.interrupt, ["SEND_EMAIL"])

  const restoredCfg = browserRunBody.config.configurable.apps.private_mcp as any
  assert.deepEqual(restoredCfg.headers, { Authorization: "Bearer secret-mcp-token" })
})

test("does not inject unrequested apps if embed excluded them", () => {
  const browserRunBody = {
    input: { messages: [], apps: {} },
    config: { configurable: { apps: {} } },
  }
  restoreEmbedAppsFromChannel(browserRunBody, RAW_CHANNEL_ASSISTANT)
  assert.deepEqual(browserRunBody.input.apps, {})
})
