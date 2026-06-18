import { collectMetrics, growthCampaign } from './metrics.js';
import { listScheduledPosts, schedulePost } from './scheduler.js';

schedulePost({
  platform: 'twitter',
  content: 'Thread: 5 habits that improved our launch metrics',
  publishAt: new Date(Date.now() + 60 * 60 * 1000),
});

console.log('Scheduled posts:', listScheduledPosts().length);
console.log('Metrics:', collectMetrics(growthCampaign('Spring Launch')));
