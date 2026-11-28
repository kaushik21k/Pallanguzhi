import {describe,it,expect} from "vitest";
import {applyMove,emptyGame,type Player} from "../src/lib/game/engine";
const players:[Player,Player]=[{id:"a",name:"Ada"},{id:"b",name:"Bea"}];
const playing=()=>({...emptyGame(players),status:"playing" as const});
describe("Pallanguzhi reducer",()=>{
 it("starts with 70 seeds across fourteen pits",()=>{const s=playing();expect(s.pits).toHaveLength(14);expect(s.pits.reduce((a,b)=>a+b,0)).toBe(70)});
 it("rejects the other player's turn, an empty pit, and an opponent pit",()=>{const s=playing();expect(applyMove(s,1,7).ok).toBe(false);const empty={...s,pits:[0,...s.pits.slice(1)]};expect(applyMove(empty,0,0).ok).toBe(false);expect(applyMove(s,0,7).ok).toBe(false)});
 it("returns new state and flips turn after a legal opening",()=>{const s=playing();const r=applyMove(s,0,0);expect(r.ok).toBe(true);if(r.ok){expect(r.state).not.toBe(s);expect(r.state.turn).toBe(1);expect(r.state.moves).toBe(1);expect(r.state.pits.reduce((a,b)=>a+b,0)+r.state.captured[0]+r.state.captured[1]).toBe(70)}});
 it("rejects malformed pit indices",()=>{expect(applyMove(playing(),0,14).ok).toBe(false);expect(applyMove(playing(),0,-1).ok).toBe(false)});
});
