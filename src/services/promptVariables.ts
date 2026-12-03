export interface PromptVariableRecord {
  key: string;
  value: string;
  updated_at: number;
}

export interface PromptHistoryRecord {
  id: string;
  workspace_id: string;
  prompt: string;
  created_at: number;
}

export interface PromptVariableDescriptor {
  token: string;
  label: string;
  description: string;
}

export const SYSTEM_PROMPT_VARIABLE_CATALOG: PromptVariableDescriptor[] = [
  { token: '{date}', label: 'Date', description: 'Current local date' },
  { token: '{time}', label: 'Time', description: 'Current 12h time' },
  { token: '{time_24}', label: 'Time 24h', description: 'Current 24h time' },
  { token: '{datetime}', label: 'Date & Time', description: 'Combined local date and time' },
  { token: '{workspace.name}', label: 'Workspace', description: 'Active workspace name' },
  { token: '{model.name}', label: 'Model', description: 'Active local or remote model' },
  { token: '{docs.count}', label: 'Docs Count', description: 'Indexed workspace documents' },
  { token: '{device.tier}', label: 'Device Tier', description: 'Hardware inference profile' },
];

export interface PromptVariableContext {
  workspaceName: string;
  modelName: string;
  docsCount: number;
  inferenceTier: string;
}

export function normalizePromptVariableKey(rawKey: string): string {
  return rawKey
    .trim()
    .replace(/^\{+|\}+$/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_');
}

/**
 * Expands known built-in and user-defined `{variable}` placeholders in a workspace system prompt.
 * Unknown braces (such as JSON snippets) are preserved untouched.
 */
export function expandSystemPromptVariables(
  template: string,
  context: PromptVariableContext,
  customVariables: PromptVariableRecord[] = [],
  now: Date = new Date()
): string {
  if (!template || !template.includes('{')) return template;

  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = now.getFullYear();
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh24 = pad(now.getHours());
  const min = pad(now.getMinutes());
  const dateStr = `${yyyy}-${mm}-${dd}`;
  const time24 = `${hh24}:${min}`;
  const hour12 = now.getHours() % 12 || 12;
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  const time12 = `${hour12}:${min} ${ampm}`;

  const lookup = new Map<string, string>([
    ['date', dateStr],
    ['time', time12],
    ['time_24', time24],
    ['datetime', `${dateStr} ${time12}`],
    ['datetime_24', `${dateStr} ${time24}`],
    ['workspace.name', context.workspaceName || 'Personal'],
    ['model.name', context.modelName || 'Local Model'],
    ['docs.count', String(context.docsCount ?? 0)],
    ['device.tier', context.inferenceTier || 'Standard'],
  ]);

  for (const item of customVariables) {
    const cleanKey = normalizePromptVariableKey(item.key);
    if (cleanKey && !lookup.has(cleanKey)) {
      lookup.set(cleanKey, item.value);
    }
  }

  return template.replace(/\{([a-zA-Z0-9._-]+)\}/g, (full, rawName: string) => {
    const normalized = rawName.toLowerCase();
    return lookup.has(normalized) ? (lookup.get(normalized) ?? full) : full;
  });
}
