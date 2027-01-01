import { z } from 'zod';

export const INSTAGRAM_ACCOUNTS = ['main', 'chess', 'brewnova'] as const;
export type InstagramAccount = (typeof INSTAGRAM_ACCOUNTS)[number];

/** Only addresses on the hosts Instagram itself uses; anything else becomes empty. */
function urlOn(hosts: string[]) {
  return z
    .string()
    .nullish()
    .transform((v) => {
      try {
        const url = new URL(v ?? '');
        const known = hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
        return url.protocol === 'https:' && known ? url.href : '';
      } catch {
        return '';
      }
    });
}
const pictureUrl = urlOn(['cdninstagram.com', 'fbcdn.net']);
const postUrl = urlOn(['instagram.com']);
const count = z.number().int().nonnegative().nullish().transform((v) => v ?? null);

const PostSchema = z.object({
  id: z.string(),
  caption: z.string(),
  url: postUrl,
  picture: pictureUrl,
  postedAt: z.string(),
  likes: count,
  comments: count,
});
export type InstagramPost = z.infer<typeof PostSchema>;

const ConnectedSchema = z.object({
  status: z.literal('ok'),
  username: z.string().regex(/^[\w.]+$/),
  followers: count,
  postCount: count,
  posts: z.array(PostSchema),
});
const AccountReplySchema = z.discriminatedUnion('status', [
  ConnectedSchema,
  z.object({ status: z.literal('not_connected') }),
  z.object({ status: z.literal('bad_key') }),
  z.object({ status: z.literal('unavailable') }),
]);
export type InstagramReply = z.infer<typeof AccountReplySchema>;
export type InstagramConnected = z.infer<typeof ConnectedSchema>;

export const InstagramRepliesSchema = z.object({
  main: AccountReplySchema,
  chess: AccountReplySchema,
  brewnova: AccountReplySchema,
});
export type InstagramReplies = z.infer<typeof InstagramRepliesSchema>;

// ---------------------------------------------------------------- Reading Instagram's answers

const ProfileAnswer = z.object({
  username: z.string(),
  followers_count: count,
  media_count: count,
});
const MediaAnswer = z.object({ data: z.array(z.unknown()) });
const MediaItem = z.object({
  id: z.string(),
  caption: z.string().nullish(),
  media_type: z.string().nullish(),
  media_url: z.string().nullish(),
  thumbnail_url: z.string().nullish(),
  permalink: z.string().nullish(),
  timestamp: z.string().nullish(),
  like_count: count,
  comments_count: count,
});

export function parseInstagram(profile: unknown, media: unknown): InstagramConnected {
  const p = ProfileAnswer.parse(profile);
  const posts = MediaAnswer.parse(media).data.flatMap((raw) => {
    const m = MediaItem.safeParse(raw);
    if (!m.success) return [];
    const { data } = m;
    return [
      {
        id: data.id,
        caption: (data.caption ?? '').trim().slice(0, 200),
        url: data.permalink,
        // A video's own address isn't a picture, so only its cover is used.
        picture: data.thumbnail_url ?? (data.media_type === 'VIDEO' ? '' : data.media_url),
        postedAt: data.timestamp ?? '',
        likes: data.like_count,
        comments: data.comments_count,
      },
    ];
  });
  return ConnectedSchema.parse({
    status: 'ok',
    username: p.username,
    followers: p.followers_count,
    postCount: p.media_count,
    posts,
  });
}
