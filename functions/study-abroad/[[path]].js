import { scholarships } from '../_p3seo.js';
export const onRequestGet = (ctx) => scholarships(ctx, 'pv', [].concat(ctx.params.path || []).filter(Boolean));
