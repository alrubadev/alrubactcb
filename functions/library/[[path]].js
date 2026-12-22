import { library } from '../_p3seo.js';
export const onRequestGet = (ctx) => library(ctx, [].concat(ctx.params.path || []).filter(Boolean));
