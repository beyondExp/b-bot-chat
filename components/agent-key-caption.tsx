"use client"

import { useEffect, useState } from "react"
import { getAuthToken } from "@/lib/api"
import { readShownAgentKey } from "@/lib/agent-key"
import { useI18n } from "@/lib/i18n"

type Allowance = {
  nickname?: string | null
  token_limit?: number | null
  unlimited?: boolean
  allowed?: boolean
}

/** One line under the agent name: personal key, or company key plus this user's token cap. */
export function AgentKeyCaption({ agent, fallback = null }: { agent: any; fallback?: string | null }) {
  const { t } = useI18n()
  const shown = readShownAgentKey(agent)
  const companyKeyId = shown.source === "company" ? shown.companyKeyId : null
  const [allowance, setAllowance] = useState<Allowance | null>(null)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    if (companyKeyId == null) {
      setAllowance(null)
      setDenied(false)
      return
    }
    let cancelled = false
    const token = getAuthToken()
    if (!token) return
    void fetch(`/api/company-key-allowance?key_id=${encodeURIComponent(String(companyKeyId))}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then(async (response) => {
        if (cancelled) return
        if (response.status === 403) {
          setDenied(true)
          setAllowance(null)
          return
        }
        if (!response.ok) return
        setDenied(false)
        setAllowance((await response.json()) as Allowance)
      })
      .catch(() => {
        if (!cancelled) setAllowance(null)
      })
    return () => {
      cancelled = true
    }
  }, [companyKeyId])

  if (shown.source === "unknown") return fallback ? <span>{fallback}</span> : null
  if (shown.source === "personal") {
    return <span>{t("agentKey.personal")}</span>
  }
  if (denied) return <span>{t("agentKey.denied")}</span>

  const name = allowance?.nickname?.trim() || shown.label
  const title = name
    ? t("agentKey.companyNamed").replace("{name}", name)
    : t("agentKey.company")
  if (allowance?.unlimited) return <span>{`${title} · ${t("agentKey.unlimited")}`}</span>
  if (allowance?.token_limit != null) {
    const count = new Intl.NumberFormat().format(allowance.token_limit)
    return <span>{`${title} · ${t("agentKey.allowance").replace("{count}", count)}`}</span>
  }
  return <span>{title}</span>
}
