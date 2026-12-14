import { wrap } from './_adapter.mjs';
import handler from '../../api/member.js';
export default wrap(handler);
export const config = { path: '/api/member' };
