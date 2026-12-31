import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function db(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
 return {prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)??null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}}}}}}}};
}
