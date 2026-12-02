import type { Tone } from '@/constants/theme';

export type Chapter = {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // omitted = ongoing
  tone: Tone;
  description: string;
};

export type Memory = {
  id: string;
  chapterId: string;
  title: string;
  date: string; // YYYY-MM-DD
  location: string;
  story: string;
  tone: Tone;
  song?: string;
  /** YouTube / Spotify link for the song. */
  songUrl?: string;
  /** Storage paths (cloud) or local URIs. Empty = gradient placeholder. */
  photos: string[];
  /** auth user id of whoever added it (cloud mode only). */
  createdBy?: string;
};

/** Sample data shown in local demo mode (no Supabase configured). */
export const seedChapters: Chapter[] = [
  { id: 'met', title: 'The day we met', startDate: '2022-05-04', endDate: '2022-05-04', tone: 'peach', description: 'Where it all started.' },
  { id: 'year-one', title: 'Our first year', startDate: '2022-05-04', endDate: '2023-05-04', tone: 'rose', description: 'Learning everything about each other.' },
  { id: 'dalat', title: 'Đà Lạt getaway', startDate: '2024-06-12', endDate: '2024-06-15', tone: 'sky', description: 'Our first trip away together. Chilly air, misty mornings and a lot of coffee.' },
  { id: 'moving-in', title: 'Moving in together', startDate: '2025-03-01', endDate: '2026-02-14', tone: 'sage', description: 'Our first home, our first plants, our first fights about the dishes.' },
  { id: 'year-four', title: 'Year four', startDate: '2026-02-14', tone: 'sunset', description: 'Still writing this one.' },
];

export const seedMemories: Memory[] = [
  { id: 'm1', chapterId: 'met', title: 'First date', date: '2022-05-04', location: 'District 1, Saigon', story: 'Two coffees, three hours, and neither of us wanted to leave.', tone: 'peach', photos: [] },
  { id: 'm2', chapterId: 'year-one', title: 'Rainy day coffee', date: '2023-07-22', location: 'Thảo Điền', story: 'Stuck in the café by a storm. Best kind of stuck.', tone: 'lavender', photos: [] },
  { id: 'm4', chapterId: 'dalat', title: 'Day 1 · Arriving in Đà Lạt', date: '2024-06-12', location: 'Đà Lạt Night Market', story: 'Grilled rice paper, soy milk and two very cold noses.', tone: 'peach', photos: [] },
  { id: 'm5', chapterId: 'dalat', title: 'Sunset at Tuyền Lâm', date: '2024-06-13', location: 'Tuyền Lâm Lake, Đà Lạt', story: 'We sat by the lake until the sun had fully set. You said it was the best evening of the trip, and I got my favourite photo of you laughing.', tone: 'sunset', song: 'Playlist "Đà Lạt Afternoons"', photos: [] },
  { id: 'm6', chapterId: 'dalat', title: 'Early morning coffee', date: '2024-06-14', location: 'Cầu Đất Tea Hills', story: 'Fog everywhere, warm cups in our hands.', tone: 'sage', photos: [] },
  { id: 'm7', chapterId: 'moving-in', title: 'Our first apartment', date: '2025-03-01', location: 'Bình Thạnh', story: 'Boxes everywhere and pizza on the floor.', tone: 'sky', photos: [] },
  { id: 'm8', chapterId: 'year-four', title: 'Her birthday', date: '2026-09-02', location: 'Home', story: 'A homemade cake that looked terrible and tasted great.', tone: 'lavender', photos: [] },
  { id: 'm9', chapterId: 'year-four', title: 'Weekend picnic', date: '2026-11-22', location: 'Saigon Zoo, District 1', story: 'We brought bánh mì and peach tea to the park and talked under the trees all afternoon.', tone: 'sage', photos: [] },
];
