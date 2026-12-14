import { wrap } from './_adapter.mjs';
import handler from '../../api/subscribe.js';
export default wrap(handler);
export const config = { path: '/api/subscribe' };
