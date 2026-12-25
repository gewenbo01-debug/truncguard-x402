# Installing TruncGuard x402 MCP

## Option 1: Remote Streamable HTTP (Zero Setup)
```json
{
  "mcpServers": {
    "truncguard-x402": {
      "type": "streamable-http",
      "url": "https://truncguard.psyverse.fun/mcp"
    }
  }
}
```

## Option 2: Local `stdio` via `npx`
```json
{
  "mcpServers": {
    "truncguard-x402": {
      "command": "npx",
      "args": ["-y", "github:gewenbo01-debug/truncguard-x402", "--stdio"]
    }
  }
}
```
