import type { Prisma } from '@prisma/client';
import { decryptText, encryptText } from './dataProtection';

const textKeys = new Set(['partial_closure', 'resolution_text']);

export function encryptWorkflow(workflow: Prisma.JsonObject, ticketId: string): Prisma.JsonObject {
  const protectedWorkflow = { ...workflow };

  for (const key of textKeys) {
    if (typeof protectedWorkflow[key] === 'string') {
      protectedWorkflow[key] = encryptText(protectedWorkflow[key] as string, `${ticketId}:${key}`);
    }
  }

  for (const key of ['closure_feedback', 'rating_feedback']) {
    const feedback = protectedWorkflow[key];
    if (feedback && typeof feedback === 'object' && !Array.isArray(feedback)) {
      const copy = { ...(feedback as Prisma.JsonObject) };
      if (typeof copy.comment === 'string') {
        copy.comment = encryptText(copy.comment, `${ticketId}:${key}:comment`);
      }
      protectedWorkflow[key] = copy;
    }
  }

  if (Array.isArray(protectedWorkflow.timeline_events)) {
    protectedWorkflow.timeline_events = protectedWorkflow.timeline_events.map((event, index) => {
      if (!event || typeof event !== 'object' || Array.isArray(event)) return event;
      const copy = { ...(event as Prisma.JsonObject) };
      if (typeof copy.detail === 'string') {
        copy.detail = encryptText(copy.detail, `${ticketId}:timeline:${copy.id ?? index}:detail`);
      }
      return copy;
    });
  }

  return protectedWorkflow;
}

export function decryptWorkflow(workflow: Prisma.JsonObject | null | undefined, ticketId: string): Prisma.JsonObject {
  const result = { ...((workflow ?? {}) as Prisma.JsonObject) };

  for (const key of textKeys) {
    if (typeof result[key] === 'string') {
      result[key] = decryptText(result[key], `${ticketId}:${key}`);
    }
  }

  for (const key of ['closure_feedback', 'rating_feedback']) {
    const feedback = result[key];
    if (feedback && typeof feedback === 'object' && !Array.isArray(feedback)) {
      const copy = { ...(feedback as Prisma.JsonObject) };
      if (typeof copy.comment === 'string') {
        copy.comment = decryptText(copy.comment, `${ticketId}:${key}:comment`);
      }
      result[key] = copy;
    }
  }

  if (Array.isArray(result.timeline_events)) {
    result.timeline_events = result.timeline_events.map((event, index) => {
      if (!event || typeof event !== 'object' || Array.isArray(event)) return event;
      const copy = { ...(event as Prisma.JsonObject) };
      if (typeof copy.detail === 'string') {
        copy.detail = decryptText(copy.detail, `${ticketId}:timeline:${copy.id ?? index}:detail`);
      }
      return copy;
    });
  }

  return result;
}
