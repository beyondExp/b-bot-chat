function asRecord(value: unknown): Record<string, any> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, any>
}

function positiveId(value: unknown): number | null {
  const id = Number(value)
  return Number.isFinite(id) && id > 0 ? id : null
}

export type ShownAgentKey =
  | { source: "personal"; label: string }
  | { source: "company"; companyKeyId: number; label: string }
  | { source: "unknown" }

/** Which key this chat agent is set to spend: personal, company, or not stated. */
export function readShownAgentKey(agent: any): ShownAgentKey {
  const raw = asRecord(agent?.rawData) || asRecord(agent) || {}
  const config = asRecord(raw.config) || asRecord(agent?.config) || {}
  const configurable = asRecord(config.configurable) || {}
  const ref =
    asRecord(configurable.response_model_provider_key_ref) ||
    asRecord(config.response_model_provider_key_ref)

  const companyFromConfig = positiveId(
    configurable.company_provider_key_id ??
      config.company_provider_key_id ??
      ref?.company_provider_key_id,
  )
  if (companyFromConfig) {
    return { source: "company", companyKeyId: companyFromConfig, label: "" }
  }

  const models =
    agent?.attributes?.expert_llm_models ||
    raw?.attributes?.expert_llm_models ||
    agent?.expert_llm_models
  const first = Array.isArray(models) ? models[0] : models?.data?.[0]
  const attrs = asRecord(first?.attributes) || asRecord(first) || {}
  const apps = asRecord(attrs.internal_apps)
  const choice = asRecord(apps?.provider_key)
  const companyFromModel = positiveId(choice?.company_provider_key_id)
  if (choice?.source === "company" && companyFromModel) {
    return {
      source: "company",
      companyKeyId: companyFromModel,
      label: typeof choice.label === "string" ? choice.label : "",
    }
  }

  const personal =
    configurable.user_provider_key_id ||
    config.user_provider_key_id ||
    ref?.user_provider_key_id ||
    attrs.user_provider_key?.data?.id ||
    attrs.user_provider_key
  if (personal) return { source: "personal", label: "" }
  return { source: "unknown" }
}
