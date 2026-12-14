import { wrap } from './_adapter.mjs';
import handler from '../../api/tearing-room.js';
export default wrap(handler);
export const config = { path: '/api/tearing-room' };
