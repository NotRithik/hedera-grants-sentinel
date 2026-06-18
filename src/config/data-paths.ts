import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

export function getDataDir(): string {
  const configured = process.env.DATA_DIR;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(ROOT_DIR, configured);
  }
  return path.join(ROOT_DIR, 'data');
}

export function getReviewPacketsDir(): string {
  const configured = process.env.REVIEW_PACKETS_DIR;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(ROOT_DIR, configured);
  }
  return path.join(ROOT_DIR, 'artifacts', 'review-packets');
}

export function getExamplesDir(): string {
  return path.join(ROOT_DIR, 'examples');
}
