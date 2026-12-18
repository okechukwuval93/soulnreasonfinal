import { wrap } from './_adapter.mjs';
import handler from '../../api/admin.js';
export default wrap(handler);
export const config = { path: '/api/admin' };
