import { wrap } from './_adapter.mjs';
import handler from '../../api/testimony.js';
export default wrap(handler);
export const config = { path: '/api/testimony' };
