import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: 'https://gitnexa.vercel.app', changeFrequency: 'monthly', priority: 1 },
    { url: 'https://gitnexa.vercel.app/world', changeFrequency: 'monthly', priority: 0.8 },
  ];
}
