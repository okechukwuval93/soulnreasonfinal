import { wrap } from './_adapter.mjs';
import handler from '../../api/translate.js';
export default wrap(handler);
export const config = { path: '/api/translate' };
