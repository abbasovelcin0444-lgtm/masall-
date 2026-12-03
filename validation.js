'use strict';
const NAME_RE = /^[\p{L}\p{N} _.-]{1,20}$/u;
const CODE_RE = /^[A-Z0-9]{5,7}$/;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function cleanName(v) { return typeof v === 'string' && NAME_RE.test(v.trim()) ? v.trim() : null; }
function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function validateMessage(m) {
  if (!object(m) || typeof m.type !== 'string' || m.type.length > 24) return false;
  switch (m.type) {
    case 'hello': return cleanName(m.name) !== null && typeof m.token === 'string' && m.token.length <= 80;
    case 'createRoom': return typeof m.private === 'boolean';
    case 'joinRoom': return typeof m.code === 'string' && CODE_RE.test(m.code.toUpperCase());
    case 'matchmake': return true;
    case 'leaveRoom': return true;
    case 'input': return finite(m.x) && finite(m.z) && Math.abs(m.x) <= 1.01 && Math.abs(m.z) <= 1.01 && finite(m.yaw) && Math.abs(m.yaw) < 1000 && typeof m.run === 'boolean' && typeof m.jump === 'boolean';
    case 'interact': return typeof m.target === 'string' && m.target.length <= 40;
    case 'dominoJoin': return typeof m.table === 'string' && m.table.length <= 40;
    case 'dominoDraw': return typeof m.table === 'string' && m.table.length <= 40;
    case 'dominoPass': return typeof m.table === 'string' && m.table.length <= 40;
    case 'dominoMove': return typeof m.table === 'string' && m.table.length <= 40 && Number.isInteger(m.tile) && m.tile >= 0 && m.tile < 28 && (m.side === 'left' || m.side === 'right');
    case 'profile': return cleanName(m.name) !== null;
    default: return false;
  }
}
module.exports = { clamp, cleanName, finite, object, validateMessage };
