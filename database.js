'use strict';
let Pool;try{({Pool}=require('pg'));}catch{}
class Database {
  constructor(url) { this.pool = url && Pool ? new Pool({ connectionString: url, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000 }) : null; this.ready = false; }
  async init() {
    if (!this.pool) return;
    await this.pool.query(`CREATE TABLE IF NOT EXISTS player_profiles (
      player_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 120,
      food INTEGER NOT NULL DEFAULT 2, tea INTEGER NOT NULL DEFAULT 1, owned_houses TEXT[] NOT NULL DEFAULT '{}', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await this.pool.query(`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS owned_houses TEXT[] NOT NULL DEFAULT '{}'`);
    await this.pool.query(`CREATE TABLE IF NOT EXISTS property_ownership (property_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    this.ready = true;
  }
  async load(playerId, name) {
    if (!this.ready) return null;
    const { rows } = await this.pool.query('INSERT INTO player_profiles(player_id,display_name) VALUES($1,$2) ON CONFLICT(player_id) DO UPDATE SET display_name=EXCLUDED.display_name, updated_at=NOW() RETURNING coins,food,tea,owned_houses', [playerId, name]);
    return rows[0];
  }
  async save(p) {
    if (!this.ready || !p) return;
    await this.pool.query('INSERT INTO player_profiles(player_id,display_name,coins,food,tea,owned_houses) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(player_id) DO UPDATE SET display_name=EXCLUDED.display_name,coins=EXCLUDED.coins,food=EXCLUDED.food,tea=EXCLUDED.tea,owned_houses=EXCLUDED.owned_houses,updated_at=NOW()', [p.id, p.name, p.coins, p.food, p.tea, p.ownedHouses||[]]);
  }
  async getPropertyOwner(propertyId) { if(!this.ready)return null;const {rows}=await this.pool.query('SELECT owner_id FROM property_ownership WHERE property_id=$1',[propertyId]);return rows[0]?.owner_id||null; }
  async claimProperty(propertyId,ownerId) { if(!this.ready)return {ok:false};const {rows}=await this.pool.query('INSERT INTO property_ownership(property_id,owner_id) VALUES($1,$2) ON CONFLICT(property_id) DO NOTHING RETURNING owner_id',[propertyId,ownerId]);return {ok:rows.length>0,owner:rows[0]?.owner_id}; }
  async close() { if (this.pool) await this.pool.end(); }
}
module.exports = { Database };
