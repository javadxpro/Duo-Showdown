'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
const rooms = new Map();
const games = 20;
const cleanName = value => String(value || 'Player').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Player';
const cleanRoomName = value => String(value || '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g,' ').trim().slice(0,24);
const roomKeyFor = value => cleanRoomName(value).normalize('NFKC').toLocaleLowerCase();
const send = (ws, obj) => { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); };
function snapshot(room) {
  return { type:'state', room:room.name, host:room.host, status:room.status, match:room.match ? { bestOf:room.match.bestOf, history:room.match.history, round:room.match.round, complete:room.match.complete, roundWinner:room.match.roundWinner } : null, players:[...room.players.values()].map(p => ({ id:p.id, name:p.name, avatar:p.avatar, ready:p.ready, connected:!!p.ws, wins:p.wins, losses:p.losses, total:p.total })) };
}
function broadcast(room) { const state = snapshot(room); room.players.forEach(p => send(p.ws, state)); }
function finishRound(room) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer=null; }
  const r = room.match?.round;
  if (!r || r.done || ![...room.players.values()].every(p => r.scores[p.id] !== undefined)) return;
  r.done = true;
  const scores = Object.entries(r.scores).sort((a,b) => b[1] - a[1]);
  let winner = scores[0]?.[0]; if (scores.length === 2 && scores[0][1] === scores[1][1]) winner = null;
  if (winner) { room.players.get(winner).wins++; const loser = [...room.players.keys()].find(id => id !== winner); if (loser) room.players.get(loser).losses++; }
  room.players.forEach(p => { p.total += r.scores[p.id] || 0; });
  room.match.history.push({ index:r.index, game:r.game, seed:r.seed, scores:r.scores, winner });
  room.match.roundWinner = winner;
  room.status = room.match.history.length >= room.match.bestOf || [...room.players.values()].some(p => p.wins > Math.floor(room.match.bestOf/2)) ? 'between' : 'between';
  room.match.complete = room.match.history.length >= room.match.bestOf || [...room.players.values()].some(p => p.wins > Math.floor(room.match.bestOf/2));
  broadcast(room);
}
function handle(ws, msg) {
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
  if (msg.type === 'create') {
    const playerId = typeof msg.playerId === 'string' && /^[\w-]{8,80}$/.test(msg.playerId) ? msg.playerId : crypto.randomUUID();
    const name = cleanRoomName(msg.roomName), key = roomKeyFor(name);
    if (!key) return send(ws,{type:'error',message:'Enter a room name first.'});
    if (rooms.has(key)) return send(ws,{type:'error',message:'That room name is already in use. Choose another.'});
    const p = { id:playerId, name:cleanName(msg.name), avatar:String(msg.avatar || '🦊').slice(0,8), ready:true, ws, wins:0, losses:0, total:0 };
    const room = { code:key, name, host:playerId, status:'lobby', players:new Map([[playerId,p]]), match:null, created:Date.now() };
    rooms.set(key, room); ws.roomKey=key; ws.playerId=playerId; send(ws,{ type:'created', roomName:name, playerId }); broadcast(room); return;
  }
  if (msg.type === 'join') {
    const key=roomKeyFor(msg.roomName); const room=rooms.get(key);
    if (!room) return send(ws,{type:'error',message:'Room not found. Check the room name.'});
    const playerId = typeof msg.playerId === 'string' && /^[\w-]{8,80}$/.test(msg.playerId) ? msg.playerId : crypto.randomUUID();
    let p=room.players.get(playerId);
    if (!p && room.players.size >= 2) return send(ws,{type:'error',message:'This room is full.'});
    if (!p) { p={id:playerId,name:cleanName(msg.name),avatar:String(msg.avatar || '🐼').slice(0,8),ready:false,ws,wins:0,losses:0,total:0}; room.players.set(playerId,p); }
    else { p.ws=ws; p.name=cleanName(msg.name || p.name); p.avatar=String(msg.avatar || p.avatar).slice(0,8); }
    ws.roomKey=key; ws.playerId=playerId; send(ws,{type:'joined',roomName:room.name,playerId}); broadcast(room); return;
  }
  const room=rooms.get(ws.roomKey); const player=room?.players.get(ws.playerId);
  if (!room || !player || player.ws !== ws) return;
  if (msg.type === 'leave') {
    if (room.host === player.id) { room.players.forEach(p=>{ if(p.id!==player.id)send(p.ws,{type:'closed',message:'The host closed this room.'}); }); rooms.delete(room.code); }
    else { room.players.delete(player.id); room.match=null; room.status='lobby'; const host=room.players.get(room.host); if(host)host.ready=true; broadcast(room); }
    ws.roomKey=null; ws.playerId=null; return;
  }
  if (msg.type === 'profile') { player.name=cleanName(msg.name); player.avatar=String(msg.avatar || '🎮').slice(0,8); broadcast(room); }
  if (msg.type === 'ready' && room.status==='lobby') { player.ready=!!msg.ready; broadcast(room); }
  if (msg.type === 'start') {
    if (room.host !== player.id) return send(ws,{type:'error',message:'Only the room host can start the match.'});
    if (room.players.size !== 2 || ![...room.players.values()].every(p=>p.ready)) return send(ws,{type:'error',message:'Both players must be connected and ready.'});
    const bestOf=[3,5,7].includes(Number(msg.bestOf)) ? Number(msg.bestOf) : 5;
    room.match={bestOf,history:[],round:null,complete:false,used:[]}; room.status='playing'; beginRound(room,msg.game); return;
  }
  if (msg.type === 'next') {
    if (room.host !== player.id || room.status !== 'between' || room.match?.complete) return;
    beginRound(room,msg.game); return;
  }
  if (msg.type === 'submit') {
    const round=room.match?.round;
    if (room.status!=='playing' || !round || round.done || msg.index!==round.index || round.scores[player.id] !== undefined) return;
    const score=Number(msg.score);
    if (!Number.isFinite(score) || score<0 || score>1000) return send(ws,{type:'error',message:'Invalid score was rejected.'});
    round.scores[player.id]=Math.round(score); broadcast(room); finishRound(room); return;
  }
  if (msg.type === 'rematch' && room.status==='between' && room.match?.complete && room.host===player.id) {
    room.players.forEach(p=>{p.wins=0;p.losses=0;p.total=0;p.ready=true;}); room.match=null; room.status='lobby'; broadcast(room);
  }
}
function beginRound(room, requested) {
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer=null; }
  let game=Number(requested);
  if (!Number.isInteger(game) || game<0 || game>=games || room.match.used.includes(game)) {
    const available=Array.from({length:games},(_,i)=>i).filter(i=>!room.match.used.includes(i));
    game=available[Math.floor(Math.random()*available.length)] ?? Math.floor(Math.random()*games);
  }
  room.match.used.push(game); const index=room.match.history.length; room.match.round={index,game,seed:crypto.randomBytes(4).readUInt32BE(0),scores:{},done:false}; room.status='playing'; broadcast(room);
  room.roundTimer=setTimeout(()=>{
    if (room.status==='playing' && room.match?.round && !room.match.round.done) {
      room.players.forEach(p=>{ if(room.match.round.scores[p.id]===undefined) room.match.round.scores[p.id]=0; }); finishRound(room);
    }
  }, 90000);
}
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if (url.pathname==='/health') { res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify({ok:true,rooms:rooms.size})); }
  let pathname=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
  const file=path.resolve(ROOT,'.'+pathname);
  if (!file.startsWith(ROOT+path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file,(err,data)=>{ if(err){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});return res.end('Not found');} res.writeHead(200,{'content-type':MIME[path.extname(file)]||'application/octet-stream','x-content-type-options':'nosniff','cache-control':'no-cache'});res.end(data); });
});
const wss=new WebSocketServer({server,maxPayload:4096});
wss.on('connection',ws=>{ws.on('message',raw=>{try{handle(ws,JSON.parse(raw.toString()));}catch{send(ws,{type:'error',message:'Could not process that message.'});}});ws.on('close',()=>{const room=rooms.get(ws.roomKey);const p=room?.players.get(ws.playerId);if(p?.ws===ws){p.ws=null;broadcast(room);if(room.players.size===1&&room.status==='lobby')setTimeout(()=>{if(room.players.size===1&&!room.players.values().next().value.ws)rooms.delete(room.code);},120000);}});});
server.listen(PORT,'0.0.0.0',()=>console.log(`Duo Showdown ready on http://0.0.0.0:${PORT}`));
