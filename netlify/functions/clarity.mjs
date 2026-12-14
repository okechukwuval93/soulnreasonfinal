import { wrap } from './_adapter.mjs';
import handler from '../../api/clarity.js';
export default wrap(handler);
export const config = { path: '/api/clarity' };
