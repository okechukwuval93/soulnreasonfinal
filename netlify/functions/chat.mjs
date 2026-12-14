import { wrap } from './_adapter.mjs';
import handler from '../../api/chat.js';
export default wrap(handler);
export const config = { path: '/api/chat' };
