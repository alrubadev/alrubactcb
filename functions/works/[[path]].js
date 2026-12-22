import { works } from '../_p3seo.js';
export const onRequestGet = (ctx) => works(ctx, [].concat(ctx.params.path || []).filter(Boolean));
