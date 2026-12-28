import assert from "node:assert/strict";
import { room } from "../rooms.mjs";
const actors = [{ role: 0 }, { role: 1 }, { role: 2 }, { role: -1 }];
const create = (players) =>
  room({ action: "create", lobby: true, players }, null, actors[2]);
const ids = new Set();
for (const [names, common] of [
  [["A", "B", "C"], true],
  [["D", "E", "F"], false],
  [["G", "H", "I", "J"], false],
]) {
  const r = await create(names);
  assert(!ids.has(r.id));
  ids.add(r.id);
  assert(r.ticket);
  const call = (i, action, fields = {}) =>
    room(
      {
        action,
        id: r.id,
        manage: i === 2,
        ticket: i < 2 ? r.ticket : null,
        ...fields,
      },
      null,
      actors[i],
    );
  const watch = await call(3, "read");
  assert(!JSON.stringify(watch).includes(r.ticket));
  assert.deepEqual(watch.players, names);
  assert.equal(watch.first, null);
  await assert.rejects(call(3, "join", { ticket: r.ticket }));
  await assert.rejects(call(0, "join", { ticket: null }));
  await call(0, "join");
  await assert.rejects(call(0, "toss", { call: 0 }));
  await call(1, "join");
  await assert.rejects(call(0, "pick", { player: names[0], index: 0 }));
  await assert.rejects(call(2, "toss", { call: 0 }));
  let next = await call(1, "toss", { call: 1 });
  assert.equal(next.first, (await call(3, "read")).first);
  await assert.rejects(call(0, "toss", { call: 0 }));
  await call(3, "chat", { name: "Guest", message: "Hello" });
  if (common)
    next = await call(next.turn, "common", { player: names.at(-1), index: 0 });
  for (const player of names.slice(0, names.length - (names.length % 2))) {
    const fields = { player, index: next.picks.length };
    await assert.rejects(call(1 - next.turn, "pick", fields));
    await assert.rejects(call(next.turn, "pick", { ...fields, ticket: null }));
    await assert.rejects(call(2, "pick", fields));
    next = await call(next.turn, "pick", fields);
  }
  assert.equal(next.phase, "locked");
  assert.equal(next.shared, names.length % 2 ? names.at(-1) : "");
  await assert.rejects(call(0, "pick", { player: names[0], index: 0 }));
  const undo={index:next.picks.length,player:next.picks.at(-1).player};
  await assert.rejects(call(3,"rollback",undo));
  await assert.rejects(call(0,"rollback",undo));
  const back=await call(2,"rollback",undo);
  assert.equal(back.picks.length,undo.index-1);
  assert.equal(back.shared,common?names.at(-1):"");
  await assert.rejects(call(2,"rollback",undo));
  await call(back.turn,"pick",{player:undo.player,index:back.picks.length});
  await call(2, "startMatch");
  await assert.rejects(call(2,"rollback",undo));
  await call(1, "finishMatch");
  const outcome = { winner: "Prime Mishra", start: "06:00", end: "09:00" };
  await assert.rejects(call(3, "finish", outcome));
  await assert.rejects(call(2, "finish", { ...outcome, end: "26:00" }));
  await call(2, "finish", outcome);
  assert.equal((await call(3, "read")).result.winner, outcome.winner);
  await assert.rejects(call(0, "finish", outcome));
}
console.log(
  "Private seats, shared toss, alternating picks, common, lock and outcome passed",
);

const guest={role:-1},access=crypto.randomUUID();
const msg={action:"create",linkRoom:true,lobby:true,access,requestId:crypto.randomUUID(),players:["A","B","C","D"]};
const org=await room(msg,null,guest);
const [d,m]=org.captainLinks;
assert.notEqual(d,m);
const op=(key,action,fields={})=>room({id:org.id,action,access:key,...fields},null,guest);
await assert.rejects(room({...msg,access:crypto.randomUUID()},null,guest));
const watch=await op(null,"read",{manage:true});
for(const secret of [access,d,m])assert.ok(!JSON.stringify(watch).includes(secret));
assert.equal(watch.role,-1);
await assert.rejects(op(null,"join"));
await assert.rejects(op(null,"toss",{call:0}));
assert.equal((await op(d,"join")).role,0);
assert.equal((await op(m,"join")).role,1);
const tossed=await op(d,"toss",{call:0});
const fields={player:"A",index:0};
await assert.rejects(op(null,"pick",fields));
await assert.rejects(op(access,"pick",fields));
await op([d,m][tossed.first],"pick",fields);
assert.equal((await op(null,"read")).picks.length,1);
await op(null,"chat",{message:"Hi",name:"Fan"});
assert.equal((await op(d,"read")).chat.at(-1).message,"Hi");
