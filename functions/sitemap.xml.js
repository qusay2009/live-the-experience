import { sitemap } from '../server/pages.js';

export const onRequestGet = (context) => sitemap(context);
