import { wrap } from './_adapter.mjs';
import handler from '../../api/unsubscribe.js';
export default wrap(handler);
export const config = { path: '/api/unsubscribe' };
