import { scholarships } from '../_p3seo.js';
export const onRequestGet = (ctx) => scholarships(ctx, 'sc', [].concat(ctx.params.path || []).filter(Boolean));
