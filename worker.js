import { handleApi } from './server/app.js';
import { experiencePage, sitemap } from './server/pages.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      return handleApi(request, env, (p) => ctx.waitUntil(p));
    }

    if (pathname === '/sitemap.xml' && request.method === 'GET') {
      return sitemap({ request, env, params: {} });
    }

    const expAr = pathname.match(/^\/experiences\/([^/]+)\/?$/);
    if (expAr && request.method === 'GET') {
      return experiencePage({ request, env, params: { slug: decodeURIComponent(expAr[1]) } }, 'ar');
    }

    const expEn = pathname.match(/^\/en\/experiences\/([^/]+)\/?$/);
    if (expEn && request.method === 'GET') {
      return experiencePage({ request, env, params: { slug: decodeURIComponent(expEn[1]) } }, 'en');
    }

    return env.ASSETS.fetch(request);
  },
};
