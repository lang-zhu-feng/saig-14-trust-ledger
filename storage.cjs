'use strict'
const fs=require('node:fs'),path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {dir}=require('./config.cjs')
fs.mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(path.join(dir,'orders.sqlite'))
db.exec(`PRAGMA busy_timeout=4000;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, body TEXT);
CREATE TABLE IF NOT EXISTS decisions(id TEXT, uid INTEGER, status TEXT, note TEXT, at INTEGER);
CREATE TABLE IF NOT EXISTS review_events(seq INTEGER PRIMARY KEY, oid TEXT, body TEXT);
CREATE TABLE IF NOT EXISTS inbox(mid INTEGER PRIMARY KEY, uid INTEGER, body TEXT, seen INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS inbox_owner ON inbox(uid,mid);
CREATE TABLE IF NOT EXISTS reviewers(uid INTEGER PRIMARY KEY, granted INTEGER NOT NULL);`)
const get=(sql,...p)=>db.prepare(sql).get(...p)
const all=(sql,...p)=>db.prepare(sql).all(...p)
const run=(sql,...p)=>db.prepare(sql).run(...p)

module.exports={db,get,all,run}
