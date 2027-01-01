import type { Change } from '../changes/changes.service.js';

/** What the app's service worker shows. A new message replaces an older one with the same tag. */
export type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag?: string;
};
/** Looks up what a note, heart, item or saving belongs to. */
export type TextOf = (
  kind: 'memory' | 'entry' | 'wish',
  id: string,
) => Promise<string>;

const short = (text: string | null | undefined, max = 100) => {
  const line = (text ?? '').replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/** Stickers and GIFs are stored as "[sticker:…]" / "[gif:…]" text. */
const noteText = (body: string) => {
  if (body.startsWith('[sticker:')) return 'sent a sticker 💖';
  if (body.startsWith('[gif:')) return 'sent a GIF';
  return short(body);
};

/** 1500000 → "1.500.000 ₫" (same as src/utils/money.ts in the app) */
const money = (amount: number) =>
  `${String(Math.abs(Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;

const PAGES = { memory: 'memory', entry: 'diary', wish: 'wish' } as const;

/** Saved without changing anything that shows. */
export function isQuiet({ op, row, old }: Change) {
  if (op !== 'update' || !old) return false;
  const visible = (value: object) =>
    JSON.stringify({ ...value, updatedAt: undefined, memoryId: undefined });
  const memoryOf = (value: object) =>
    'memoryId' in value ? value.memoryId : null;
  // A wish that only lost its memory stays quiet; one that got a memory doesn't.
  return (
    visible(row) === visible(old) &&
    (!memoryOf(row) || memoryOf(row) === memoryOf(old))
  );
}

/** The notification for the other person, or null. Same texts as api/push.js (Supabase). */
export async function describe(
  change: Change,
  name: string,
  textOf: TextOf,
): Promise<PushMessage | null> {
  if (isQuiet(change)) return null;
  const { op } = change;
  switch (change.resource) {
    case 'snap': {
      const caption = short(change.row.caption);
      return op === 'delete'
        ? {
            title: `🗑️ ${name} deleted a snap`,
            body: caption,
            url: '/snaps',
            tag: 'snap',
          }
        : {
            title: `📸 ${name} sent a snap`,
            body: caption || 'Tap to see it',
            url: '/snaps',
            tag: 'snap',
          };
    }
    case 'memory': {
      const { id, title } = change.row;
      const rest = {
        body: short(title),
        url: op === 'delete' ? '/journey' : `/memory/${id}`,
        tag: `memory-${id}`,
      };
      if (op === 'create')
        return { title: `✨ ${name} added a memory`, ...rest };
      if (op === 'update')
        return { title: `✏️ ${name} edited a memory`, ...rest };
      return { title: `🗑️ ${name} deleted a memory`, ...rest };
    }
    case 'chapter': {
      const { id, title } = change.row;
      const rest = {
        body: short(title),
        url: `/chapter/${id}`,
        tag: `chapter-${id}`,
      };
      if (op === 'create')
        return { title: `📖 ${name} started a new chapter`, ...rest };
      if (op === 'update')
        return { title: `✏️ ${name} edited a chapter`, ...rest };
      return {
        ...rest,
        title: `🗑️ ${name} deleted a chapter`,
        body: `${short(title)} (and its memories)`,
        url: '/journey',
      };
    }
    case 'entry': {
      const { id, body } = change.row;
      const rest = { url: `/diary/${id}`, tag: `diary-${id}` };
      if (op === 'create')
        return {
          title: `📔 ${name} wrote in the diary`,
          body: short(body) || 'Added photos',
          ...rest,
        };
      if (op === 'update')
        return {
          title: `✏️ ${name} updated their diary`,
          body: short(body) || 'Changed photos',
          ...rest,
        };
      return {
        ...rest,
        title: `🗑️ ${name} deleted a diary entry`,
        body: short(body),
        url: '/diary',
      };
    }
    case 'wish': {
      const { row, old } = change;
      const rest = {
        body: short(row.title),
        url: `/wish/${row.id}`,
        tag: `wish-${row.id}`,
      };
      if (op === 'create') return { title: `🌟 ${name} added a wish`, ...rest };
      if (op === 'delete')
        return { ...rest, title: `🗑️ ${name} removed a wish`, url: '/bucket' };
      if (row.done && !old?.done)
        return { title: `🎉 ${name} ticked off a wish!`, ...rest };
      if (!row.done && old?.done)
        return { title: `↩️ ${name} reopened a wish`, ...rest };
      return { title: `✏️ ${name} edited a wish`, ...rest };
    }
    case 'todo': {
      const { row, old } = change;
      if (op === 'delete' || (op === 'update' && row.done === old?.done))
        return null;
      const rest = {
        body: `${short(row.title)} · ${short(await textOf('wish', row.itemId))}`,
        url: `/wish/${row.itemId}`,
        tag: `wish-${row.itemId}`,
      };
      if (op === 'create')
        return { title: `🛍️ ${name} added something to get`, ...rest };
      return {
        title: row.done
          ? `✅ ${name} got something for a wish`
          : `↩️ ${name} unticked something`,
        ...rest,
      };
    }
    case 'saving': {
      const { amount, itemId } = change.row;
      if (op !== 'create') return null;
      return {
        title:
          amount > 0
            ? `💰 ${name} saved ${money(amount)}`
            : `💸 ${name} took out ${money(amount)}`,
        body: short(await textOf('wish', itemId)),
        url: `/wish/${itemId}`,
        tag: `wish-${itemId}`,
      };
    }
    case 'comment': {
      const { kind, targetId, body } = change.row;
      if (op !== 'create') return null;
      const did = {
        memory: 'left a note',
        entry: 'replied to a diary',
        wish: 'left a note on a wish',
      }[kind];
      return {
        title: `💬 ${name} ${did}`,
        body: noteText(body),
        url: `/${PAGES[kind]}/${targetId}`,
      };
    }
    case 'heart': {
      const { kind, targetId } = change.row;
      if (op !== 'create') return null;
      return {
        title: `❤️ ${name} loved ${kind === 'memory' ? 'a memory' : 'a diary entry'}`,
        body: short(await textOf(kind, targetId)),
        url: `/${PAGES[kind]}/${targetId}`,
      };
    }
    case 'member': {
      const { row, old } = change;
      if (row.avatarPath !== old?.avatarPath)
        return {
          title: `🖼️ ${name} changed their photo`,
          body: 'Take a look',
          url: '/us',
          tag: 'profile',
        };
      if (row.name !== old?.name)
        return {
          title: `🏷️ ${old?.name || 'Your love'} is now “${name}”`,
          body: 'New name in the app',
          url: '/us',
          tag: 'profile',
        };
      return null;
    }
  }
}
