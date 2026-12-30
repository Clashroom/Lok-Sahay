import { z } from 'zod';
import { readDataset } from './datasets';

export type Command =
  | { kind: 'status' | 'start' | 'notify' | 'webhook' }
  | { kind: 'assign'; departmentId?: string; officer?: string }
  | { kind: 'ask' | 'resolve'; note: string };

// Only explicit single commands execute. Model output is a suggestion, never a write capability.
export async function parseCommand(text: string): Promise<Command | null> {
  const command = text.trim().replace(/^please\s+/i, '').replace(/[.!]$/, '').trim();
  if (/^(?:status|check status|show status)$/i.test(command)) return { kind: 'status' };
  if (/^(?:start|start work|mark (?:as )?in progress)$/i.test(command)) return { kind: 'start' };
  if (/^(?:notify(?: citizen)?|send status update)$/i.test(command)) return { kind: 'notify' };
  if (/^(?:(?:trigger|send|dispatch) )?webhook$/i.test(command)) return { kind: 'webhook' };
  const note = text.trim().match(/^(ask|resolve)\s*:\s*(.+)$/i);
  if (note) return { kind: note[1].toLowerCase() as 'ask' | 'resolve', note: note[2] };
  if (/^(?:auto[- ]?)?(?:assign|route)(?: to (?:the )?responsible department)?$/i.test(command)) return { kind: 'assign' };
  const match = command.match(/^(?:reassign|transfer|route|assign) (?:to )?(.+?)(?: (?:officer |@)([\w-]+))?$/i);
  if (!match) return null;
  const target = match[1].toLowerCase().replace(/ department$/, '');
  const dept = (await readDataset('departments')).find(row =>
    [row.department_id, row.department_name].some(value => value.toLowerCase().replace(/ department$/, '') === target));
  return dept ? { kind: 'assign', departmentId: dept.department_id, officer: match[2]?.toUpperCase() } : null;
}

const choices = ['status', 'assign', 'start work', 'notify citizen', 'trigger webhook', 'unknown'] as const;
export async function suggestCommand(text: string) {
  const base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol)) return null;
  const departments = await readDataset('departments');
  const targets = ['none', ...departments.map(d => d.department_id)];
  const response = await fetch(new URL('/api/chat', base), {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen3.5:2b', stream: false, think: false, options: { temperature: 0, num_predict: 80 },
      format: { type: 'object', required: ['command', 'department'], properties: {
        command: { type: 'string', enum: choices }, department: { type: 'string', enum: targets },
      } },
      messages: [
        { role: 'system', content: 'Classify ONE admin request. Use unknown for negation, multiple, unclear or unsupported actions. Use assign for routing, transfer or handoff. Department is none unless explicitly named. Directory: ' +
          departments.map(d => d.department_id + ': ' + d.department_name).join('; ') },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!response.ok) return null;
  const plan = z.object({ command: z.enum(choices), department: z.string() })
    .parse(JSON.parse((await response.json()).message.content));
  if (!targets.includes(plan.department) || plan.command === 'unknown') return null;
  return plan.command === 'assign' && plan.department !== 'none' ? 'assign to ' + plan.department : plan.command;
}
