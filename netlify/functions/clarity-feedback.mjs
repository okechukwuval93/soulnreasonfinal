import { wrap } from './_adapter.mjs';
import handler from '../../api/clarity-feedback.js';
export default wrap(handler);
export const config = { path: '/api/clarity-feedback' };
