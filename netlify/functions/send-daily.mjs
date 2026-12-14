import { wrap } from './_adapter.mjs';
import handler from '../../api/send-daily.js';
export default wrap(handler);
export const config = { path: '/api/send-daily' };
