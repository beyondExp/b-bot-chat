/**
 * Server-side hydration of trusted MCP/app credentials for public Embed runs.
 *
 * MainAPI's `/v3/public/distribution-channels/*` endpoints intentionally strip
 * secret headers (`Authorization`, `X-API-Key`, `Cookie`), URL query tokens,
 * and `apiKey` fields so anonymous browsers never see them. Before `embed-proxy`
 * forwards a stream request to Synapse, this helper restores the channel's
 * trusted server-side credentials for apps already included in the run payload
 * and ensures channel `blacklist`/`interrupt` rules cannot be weakened.
 */

function asRecord(value: unknown): Record<string, any> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, any>
}

function uniqueStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of values) {
    const s = String(item ?? "").trim()
    if (s && !seen.has(s)) {
      seen.add(s)
      out.push(s)
    }
  }
  return out
}

function restoreAppEntry(
  requestEntry: Record<string, any>,
  channelEntry: Record<string, any>,
): Record<string, any> {
  const next: Record<string, any> = { ...requestEntry }

  // Restore server-owned URL and auth headers for remote MCP servers
  if (typeof channelEntry.url === "string" && channelEntry.url.trim()) {
    next.url = channelEntry.url
  }
  if (asRecord(channelEntry.headers)) {
    next.headers = { ...channelEntry.headers }
  }
  const chRemote = asRecord(channelEntry.mcp_remote)
  if (chRemote) {
    const reqRemote = asRecord(requestEntry.mcp_remote) || {}
    next.mcp_remote = {
      ...reqRemote,
      ...(typeof chRemote.url === "string" && chRemote.url.trim() ? { url: chRemote.url } : {}),
      ...(asRecord(chRemote.headers) ? { headers: { ...chRemote.headers } } : {}),
    }
  }
  if (typeof channelEntry.apiKey === "string" && channelEntry.apiKey.trim()) {
    next.apiKey = channelEntry.apiKey
  }

  // Union channel-level blacklist and interrupt guardrails so browser cannot strip them
  for (const policyField of ["blacklist", "interrupt"] as const) {
    const chRules = uniqueStrings(channelEntry[policyField])
    if (chRules.length > 0) {
      const reqRules = uniqueStrings(requestEntry[policyField])
      next[policyField] = Array.from(new Set([...reqRules, ...chRules]))
    }
  }

  return next
}

function hydrateAppsContainer(
  container: Record<string, any> | null,
  channelApps: Record<string, any>,
): void {
  const reqApps = asRecord(container?.apps)
  if (!reqApps) return
  const updated: Record<string, any> = { ...reqApps }
  for (const [appKey, reqVal] of Object.entries(reqApps)) {
    const reqEntry = asRecord(reqVal)
    const chEntry = asRecord(channelApps[appKey])
    if (reqEntry && chEntry) {
      updated[appKey] = restoreAppEntry(reqEntry, chEntry)
    }
  }
  container!.apps = updated
}

/**
 * Mutates `body` in-place to restore trusted channel app credentials from the
 * unredacted Synapse assistant record fetched server-side by `embed-proxy`.
 */
export function restoreEmbedAppsFromChannel(
  body: Record<string, any> | null | undefined,
  channelAssistant: Record<string, any> | null | undefined,
): Record<string, any> | null | undefined {
  if (!body || typeof body !== "object" || !channelAssistant || typeof channelAssistant !== "object") {
    return body
  }
  const chConfig = asRecord(channelAssistant.config)
  const chConfigurable = asRecord(chConfig?.configurable)
  const channelApps = asRecord(chConfigurable?.apps) || asRecord(chConfig?.apps)
  if (!channelApps || Object.keys(channelApps).length === 0) {
    return body
  }

  const inputObj = asRecord(body.input)
  const cfgObj = asRecord(body.config)
  const configurableObj = asRecord(cfgObj?.configurable)

  hydrateAppsContainer(inputObj, channelApps)
  hydrateAppsContainer(cfgObj, channelApps)
  hydrateAppsContainer(configurableObj, channelApps)

  return body
}
