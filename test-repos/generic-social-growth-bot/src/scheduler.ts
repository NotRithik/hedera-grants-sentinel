export interface ScheduledPost {
  platform: string;
  content: string;
  publishAt: Date;
}

const queue: ScheduledPost[] = [];

export function schedulePost(post: ScheduledPost): ScheduledPost {
  queue.push(post);
  return post;
}

export function listScheduledPosts(): ScheduledPost[] {
  return [...queue].sort((a, b) => a.publishAt.getTime() - b.publishAt.getTime());
}
