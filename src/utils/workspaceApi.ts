import type { CalendarEventItem, GmailMessageItem } from '../types/jarvis';

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.status = status;
  }
}

interface RawCalendarEvent {
  id?: string;
  summary?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

interface RawGmailHeader {
  name?: string;
  value?: string;
}

interface RawGmailMessage {
  id?: string;
  snippet?: string;
  payload?: { headers?: RawGmailHeader[] };
}

function cleanSenderName(rawFrom: string): string {
  const trimmed = rawFrom.trim();
  const nameMatch = trimmed.match(/^"?([^"<]+?)"?\s*<[^>]+>$/);
  if (nameMatch?.[1]) {
    return nameMatch[1].trim();
  }
  return trimmed.replace(/[<>]/g, '').trim() || 'Unknown sender';
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

export async function fetchTodayCalendarEvents(
  accessToken: string,
  now: Date = new Date()
): Promise<CalendarEventItem[]> {
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const params = new URLSearchParams({
    timeMin: startOfDay.toISOString(),
    timeMax: endOfDay.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '12',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new WorkspaceAuthError('Google Calendar session expired. Please reconnect.', res.status);
  }
  if (!res.ok) {
    throw new Error(`Could not load Google Calendar (${res.status}).`);
  }

  const data = (await res.json()) as { items?: RawCalendarEvent[] };
  const items = Array.isArray(data.items) ? data.items : [];

  return items
    .filter((item) => item.status !== 'cancelled')
    .map((item, idx) => {
      const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
      return {
        id: item.id || `cal-${idx}`,
        summary: (item.summary || 'Untitled event').trim(),
        startIso: item.start?.dateTime || item.start?.date || startOfDay.toISOString(),
        endIso: item.end?.dateTime || item.end?.date || endOfDay.toISOString(),
        isAllDay,
        location: item.location?.trim() || undefined,
        htmlLink: item.htmlLink || undefined,
      };
    });
}

export async function fetchUnreadGmailHighlights(
  accessToken: string,
  maxResults = 6
): Promise<GmailMessageItem[]> {
  const listParams = new URLSearchParams({
    q: 'is:unread in:inbox',
    maxResults: String(maxResults),
  });

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${listParams.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (listRes.status === 401 || listRes.status === 403) {
    throw new WorkspaceAuthError('Gmail session expired. Please reconnect.', listRes.status);
  }
  if (!listRes.ok) {
    throw new Error(`Could not load Gmail inbox (${listRes.status}).`);
  }

  const listData = (await listRes.json()) as { messages?: Array<{ id?: string }> };
  const refs = Array.isArray(listData.messages) ? listData.messages.filter((m) => m.id) : [];
  if (refs.length === 0) {
    return [];
  }

  const details = await Promise.all(
    refs.slice(0, maxResults).map(async (ref) => {
      const detailUrl =
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id!)}` +
        '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date';
      const detailRes = await fetch(detailUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (detailRes.status === 401 || detailRes.status === 403) {
        throw new WorkspaceAuthError('Gmail session expired. Please reconnect.', detailRes.status);
      }
      if (!detailRes.ok) {
        return null;
      }
      const msg = (await detailRes.json()) as RawGmailMessage;
      const headers = msg.payload?.headers || [];
      const findHeader = (name: string) =>
        headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

      return {
        id: msg.id || ref.id!,
        from: cleanSenderName(findHeader('From')),
        subject: decodeHtmlEntities(findHeader('Subject') || '(No subject)'),
        snippet: decodeHtmlEntities(msg.snippet || ''),
        date: findHeader('Date'),
      } satisfies GmailMessageItem;
    })
  );

  return details.filter((item): item is GmailMessageItem => item !== null);
}

export async function fetchWorkspaceBriefing(accessToken: string, now: Date = new Date()): Promise<{
  events: CalendarEventItem[];
  messages: GmailMessageItem[];
}> {
  const [events, messages] = await Promise.all([
    fetchTodayCalendarEvents(accessToken, now),
    fetchUnreadGmailHighlights(accessToken, 6),
  ]);
  return { events, messages };
}

export function formatCalendarEventTime(event: CalendarEventItem): string {
  if (event.isAllDay) return 'All day';
  const date = new Date(event.startIso);
  if (Number.isNaN(date.getTime())) return 'Scheduled';
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
