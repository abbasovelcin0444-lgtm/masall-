'use strict';
const crypto = require('node:crypto');
const { cleanName } = require('./validation');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
class RoomManager {
  constructor({ maxSize = 8 } = {}) { this.rooms = new Map(); this.maxSize = maxSize; }
  makeCode() {
    let code;
    do { code = Array.from(crypto.randomBytes(6), b => CODE_CHARS[b % CODE_CHARS.length]).join('').slice(0, 6); } while (this.rooms.has(code));
    return code;
  }
  create(owner, isPrivate = false) {
    const code = this.makeCode();
    const room = { code, owner, private: isPrivate, createdAt: Date.now(), players: new Map(), vehicles: new Map(), props: new Map(), tables: new Map(), grill: { lit: false, skewers: 0, cookAt: 0 } };
    for (const [id, vehicle] of [['lada-1', {x: 7, z: 10, yaw: 0}], ['lada-2', {x: -9, z: 8, yaw: Math.PI}]]) room.vehicles.set(id, { id, ...vehicle, driver: null });
    this.rooms.set(code, room);
    return room;
  }
  addPlayer(room, ws, { id, token, name }) {
    if (room.players.size >= this.maxSize) return false;
    const clean = cleanName(name);
    room.players.set(id, { id, token, name: clean, ws, x: 0, z: 0, yaw: 0, action: 'idle', vehicleId: null, coins: 120, food: 2, tea: 1, lastInput: Date.now(), lastWork: 0, lastInteract: 0, disconnectedAt: null, seq: 0 });
    if (!room.owner) room.owner = id;
    return true;
  }
  findPlayer(id) { for (const room of this.rooms.values()) { const p = room.players.get(id); if (p) return { room, player: p }; } return null; }
  removePlayer(room, id) {
    const p = room.players.get(id); if (!p) return;
    if (p.vehicleId) { const car = room.vehicles.get(p.vehicleId); if (car?.driver === id) car.driver = null; }
    room.players.delete(id);
    if (room.owner === id) room.owner = room.players.keys().next().value || null;
    if (!room.players.size) this.rooms.delete(room.code);
  }
  publicRooms() { return [...this.rooms.values()].filter(r => !r.private && r.players.size < this.maxSize).map(r => ({ code: r.code, count: r.players.size, capacity: this.maxSize })); }
}
module.exports = { RoomManager };
