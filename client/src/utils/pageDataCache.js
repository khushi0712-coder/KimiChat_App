const cache = new Map();
const MAX_CACHE_ENTRIES = 50;

export const getCachedPageData = (userId, key) => {
  if (!userId) return undefined;
  return cache.get(`${userId}:${key}`);
};

export const setCachedPageData = (userId, key, value) => {
  if (!userId) return;
  const cacheKey = `${userId}:${key}`;
  cache.delete(cacheKey);
  cache.set(cacheKey, value);

  if (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
};
