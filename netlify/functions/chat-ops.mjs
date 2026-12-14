import { wrap } from './_adapter.mjs';
import handler from '../../api/chat-ops.js';
export default wrap(handler);
export const config = { path: '/api/chat-ops' };
